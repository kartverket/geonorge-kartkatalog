// Fellesvalget: valg som brukes på flere datasett samtidig.
import type { DownloadOptions } from "@/lib/schemas/download";
import {
  type DownloadAreaBlockAvailability,
  type DownloadAreaOption,
  type DownloadFormat,
  type DownloadProjectionOption,
  formatKey,
  getMatchingArea,
  resolveFormatOptions,
  resolvePolygonReferenceArea,
  resolveProjectionOptions,
  sortAreaOptionsNationwideFirst,
  unionByKey,
} from "./downloadAvailability";
import { type DownloadAreaBlock, EMPTY_AREA_BLOCK } from "./downloadUtils";

export function filterAreaBlockForProduct(
  options: DownloadOptions | null,
  bulkBlock: DownloadAreaBlock,
): DownloadAreaBlock {
  if (!options) return { ...EMPTY_AREA_BLOCK };

  if (bulkBlock.polygon) {
    if (!options.supportsPolygonSelection) return { ...EMPTY_AREA_BLOCK };

    const referenceArea = resolvePolygonReferenceArea(options.areas);
    return {
      ...EMPTY_AREA_BLOCK,
      polygon: bulkBlock.polygon,
      ...pickSupportedChoices(referenceArea ? [referenceArea] : [], bulkBlock),
    };
  }

  const matchingArea = getMatchingArea(options, bulkBlock.areaCode);
  if (!matchingArea) return { ...EMPTY_AREA_BLOCK };

  return {
    ...EMPTY_AREA_BLOCK,
    areaCode: matchingArea.area.code,
    ...pickSupportedChoices([matchingArea], bulkBlock),
  };
}

// Plukker ut projeksjonene og formatene fra fellesvalget som datasettet støtter i
// områdene. Formatnavn sammenlignes uten mellomrom, men datasettets eget navn beholdes.
function pickSupportedChoices(
  areas: DownloadAreaOption[],
  bulkBlock: DownloadAreaBlock,
): Pick<DownloadAreaBlock, "projectionCodes" | "formatNames"> {
  const projectionCodeSet = new Set(bulkBlock.projectionCodes);
  const projectionCodes = resolveProjectionOptions(areas)
    .filter((projection) => projectionCodeSet.has(projection.code))
    .map((projection) => projection.code);

  const formatNameSet = new Set(
    bulkBlock.formatNames.map((name) => name.trim()),
  );
  const formatNames = resolveFormatOptions(areas, projectionCodes)
    .filter((format) => formatNameSet.has(formatKey(format)))
    .map((format) => format.name);

  return { projectionCodes, formatNames };
}

export function appendBulkAreaBlocks(
  existingBlocks: DownloadAreaBlock[],
  newBlocks: DownloadAreaBlock[],
): DownloadAreaBlock[] {
  function keyOf(block: DownloadAreaBlock): string | null {
    if (block.gridCellCodes.length > 0) return block.gridCellCodes.join(",");
    return block.areaCode ?? block.polygon ?? null;
  }

  const merged = existingBlocks
    .filter((block) => keyOf(block) !== null)
    .map((block) => ({ ...block }));

  for (const newBlock of newBlocks) {
    const key = keyOf(newBlock);
    if (key === null) continue;

    const matchingBlock = merged.find((block) => keyOf(block) === key);

    if (matchingBlock) {
      matchingBlock.projectionCodes = Array.from(
        new Set([
          ...matchingBlock.projectionCodes,
          ...newBlock.projectionCodes,
        ]),
      );
      matchingBlock.formatNames = Array.from(
        new Set([...matchingBlock.formatNames, ...newBlock.formatNames]),
      );
    } else {
      // Kopi, så vi aldri endrer blokkene vi fikk inn når flere har samme område
      merged.push({ ...newBlock });
    }
  }

  return merged.length > 0 ? merged : [{ ...EMPTY_AREA_BLOCK }];
}

export type DownloadSelectionGapCounts = {
  areas: number;
  projections: number;
  formats: number;
};

export function getDownloadSelectionGapCounts(
  optionsList: (DownloadOptions | null)[],
  bulkBlock: DownloadAreaBlock,
): DownloadSelectionGapCounts {
  const perProductBlocks = optionsList.map((options) =>
    filterAreaBlockForProduct(options, bulkBlock),
  );

  function countGaps(
    bulkField: string[],
    getField: (block: DownloadAreaBlock) => string[],
  ) {
    if (bulkField.length === 0) return 0;
    return perProductBlocks.filter((block) => getField(block).length === 0)
      .length;
  }

  return {
    areas:
      bulkBlock.areaCode || bulkBlock.polygon
        ? perProductBlocks.filter((block) => !block.areaCode && !block.polygon)
            .length
        : 0,
    projections: countGaps(bulkBlock.projectionCodes, (b) => b.projectionCodes),
    formats: countGaps(bulkBlock.formatNames, (b) => b.formatNames),
  };
}

function unionProjectionsAcrossAreas(
  areas: DownloadAreaOption[],
): DownloadProjectionOption[] {
  return unionByKey(
    areas.map((area) => area.projections),
    (projection) => projection.code,
  );
}

function unionFormatsAcrossAreas(
  areas: DownloadAreaOption[],
): DownloadFormat[] {
  return unionByKey(
    areas.flatMap((area) =>
      area.projections.map((projection) => projection.formats),
    ),
    formatKey,
  );
}

export function resolveUnionDownloadAvailability(
  optionsList: (DownloadOptions | null)[],
  bulkBlock: Pick<
    DownloadAreaBlock,
    "areaCode" | "polygon" | "gridCellCodes" | "projectionCodes"
  >,
): DownloadAreaBlockAvailability {
  const presentOptionsList = optionsList.flatMap((options) =>
    options ? [options] : [],
  );

  const polygonCapableOptionsList = presentOptionsList.filter(
    (options) => options.supportsPolygonSelection,
  );
  const supportsPolygonSelection = polygonCapableOptionsList.length > 0;
  // Samme polygon brukes for alle datasettene, så den laveste grensen gjelder
  const polygonAreaLimits = polygonCapableOptionsList.flatMap((options) =>
    options.maxAreaKm2 !== null ? [options.maxAreaKm2] : [],
  );
  const maxAreaKm2 =
    polygonAreaLimits.length > 0 ? Math.min(...polygonAreaLimits) : null;

  const areaOptions = sortAreaOptionsNationwideFirst(
    unionByKey(
      presentOptionsList
        // Fellesvalg støtter ikke rutenett, så rutene holdes utenfor listen
        .filter((options) => !options.gridSelectionLayer)
        .map((options) => options.areas),
      (option) => option.area.code,
    ),
  );

  if (bulkBlock.polygon) {
    const displayAreasByProduct = polygonCapableOptionsList.map((options) => {
      const referenceArea = resolvePolygonReferenceArea(options.areas);
      return referenceArea ? [referenceArea] : [];
    });

    return {
      areaOptions,
      selectedArea: null,
      projectionOptions: unionByKey(
        displayAreasByProduct.map((areas) => resolveProjectionOptions(areas)),
        (projection) => projection.code,
      ),
      formatOptions: unionByKey(
        displayAreasByProduct.map((areas) =>
          resolveFormatOptions(areas, bulkBlock.projectionCodes),
        ),
        formatKey,
      ),
      supportsPolygonSelection,
      maxAreaKm2,
      selectedGridCells: [],
      gridSelectionLayer: null,
    };
  }

  const selectedArea =
    areaOptions.find((option) => option.area.code === bulkBlock.areaCode) ??
    null;

  const displayAreasByProduct = presentOptionsList.map((options) => {
    if (!bulkBlock.areaCode) return options.areas;
    const matchingArea = getMatchingArea(options, bulkBlock.areaCode);
    return matchingArea ? [matchingArea] : [];
  });

  return {
    areaOptions,
    selectedArea,
    projectionOptions: unionByKey(
      displayAreasByProduct.map((areas) =>
        bulkBlock.areaCode
          ? resolveProjectionOptions(areas)
          : unionProjectionsAcrossAreas(areas),
      ),
      (projection) => projection.code,
    ),
    formatOptions: unionByKey(
      displayAreasByProduct.map((areas) =>
        bulkBlock.projectionCodes.length === 0
          ? unionFormatsAcrossAreas(areas)
          : resolveFormatOptions(areas, bulkBlock.projectionCodes),
      ),
      formatKey,
    ),
    supportsPolygonSelection,
    maxAreaKm2,
    selectedGridCells: [],
    gridSelectionLayer: null,
  };
}
