// Valgene for ett datasett: endring av valg, hva som mangler og bygging av bestillingen.
import type { HierarchyLevel } from "@/lib/schemas/common";
import type {
  DownloadOptions,
  DownloadOrderAreaInput,
  DownloadOrderItemInput,
  DownloadOrderProjectionInput,
} from "@/lib/schemas/download";
import {
  type DownloadAreaBlockAvailability,
  type DownloadAreaOption,
  type DownloadProjectionOption,
  getMatchingGridCells,
  resolveAreaBlockAvailability,
  resolveFormatOptions,
  resolveProjectionOptions,
} from "./downloadAvailability";

export type DownloadCard = {
  uuid: string;
  title: string;
  organization: string | null;
  hierarchyLevel: HierarchyLevel | null;
  accessState: "restricted" | "open" | "protected" | null;
  distributionUrl: string;
};

export type DownloadOptionsState = {
  options: DownloadOptions | null;
  isLoading: boolean;
};

export type DownloadOptionsByUuid = Record<string, DownloadOptionsState>;

export type DownloadAreaBlock = {
  areaCode: string | null;
  polygon: string | null;
  gridCellCodes: string[];
  projectionCodes: string[];
  formatNames: string[];
};

export type DownloadSelection = {
  areaBlocks: DownloadAreaBlock[];
};

export const EMPTY_AREA_BLOCK: DownloadAreaBlock = {
  areaCode: null,
  polygon: null,
  gridCellCodes: [],
  projectionCodes: [],
  formatNames: [],
};

export const EMPTY_DOWNLOAD_SELECTION: DownloadSelection = {
  areaBlocks: [EMPTY_AREA_BLOCK],
};

// Uten område, tegnet polygon eller valgte ruter
function isEmptyAreaBlock(block: DownloadAreaBlock): boolean {
  return !block.areaCode && !block.polygon && block.gridCellCodes.length === 0;
}

// Bytter ut blokken på blockIndex og lar resten stå
function updateBlock(
  selection: DownloadSelection,
  blockIndex: number,
  update: (block: DownloadAreaBlock) => DownloadAreaBlock,
): DownloadSelection {
  return {
    areaBlocks: selection.areaBlocks.map((block, index) =>
      index === blockIndex ? update(block) : block,
    ),
  };
}

export function setBlockArea(
  selection: DownloadSelection,
  blockIndex: number,
  areaCode: string | null,
): DownloadSelection {
  return updateBlock(selection, blockIndex, () => ({
    ...EMPTY_AREA_BLOCK,
    areaCode,
  }));
}

export function setBlockPolygon(
  selection: DownloadSelection,
  blockIndex: number,
  polygon: string | null,
): DownloadSelection {
  return updateBlock(selection, blockIndex, () => ({
    ...EMPTY_AREA_BLOCK,
    polygon,
  }));
}

export function setBlockGridCells(
  selection: DownloadSelection,
  blockIndex: number,
  gridCellCodes: string[],
  options: DownloadOptions | null,
): DownloadSelection {
  return updateBlock(selection, blockIndex, (block) => {
    // Beholder projeksjoner og formater som fortsatt støttes av alle valgte
    // ruter, så brukeren slipper å velge på nytt når flere ruter legges til
    const gridCells = options
      ? getMatchingGridCells(options, gridCellCodes)
      : [];
    const projectionCodes = resolveProjectionOptions(gridCells)
      .map((projection) => projection.code)
      .filter((code) => block.projectionCodes.includes(code));
    const formatNames = resolveFormatOptions(gridCells, projectionCodes)
      .map((format) => format.name)
      .filter((name) => block.formatNames.includes(name));

    return { ...EMPTY_AREA_BLOCK, gridCellCodes, projectionCodes, formatNames };
  });
}

export function setBlockProjections(
  selection: DownloadSelection,
  blockIndex: number,
  projectionCodes: string[],
): DownloadSelection {
  return updateBlock(selection, blockIndex, (block) => ({
    ...block,
    projectionCodes,
    formatNames: [],
  }));
}

export function setBlockFormats(
  selection: DownloadSelection,
  blockIndex: number,
  formatNames: string[],
): DownloadSelection {
  return updateBlock(selection, blockIndex, (block) => ({
    ...block,
    formatNames,
  }));
}

export function addAreaBlock(selection: DownloadSelection): DownloadSelection {
  return { areaBlocks: [...selection.areaBlocks, { ...EMPTY_AREA_BLOCK }] };
}

export function canAddAreaBlock(
  optionsList: (DownloadOptions | null)[],
  selection: DownloadSelection,
): boolean {
  const presentOptionsList = optionsList.filter(
    (options): options is DownloadOptions => options !== null,
  );
  if (presentOptionsList.some((options) => options.supportsPolygonSelection)) {
    return true;
  }

  const usedAreaCodes = new Set(
    selection.areaBlocks.flatMap((block) => [
      ...(block.areaCode ? [block.areaCode] : []),
      ...block.gridCellCodes,
    ]),
  );
  const unusedAreaCodes = new Set(
    presentOptionsList.flatMap((options) =>
      options.areas
        .filter((option) => !usedAreaCodes.has(option.area.code))
        .map((option) => option.area.code),
    ),
  );
  const emptyBlockCount = selection.areaBlocks.filter(isEmptyAreaBlock).length;
  return unusedAreaCodes.size > emptyBlockCount;
}

export function removeAreaBlock(
  selection: DownloadSelection,
  blockIndex: number,
): DownloadSelection {
  return {
    areaBlocks: selection.areaBlocks.filter((_, index) => index !== blockIndex),
  };
}

export type MissingDownloadSelectionField = "area" | "projection" | "format";

function getMissingAreaBlockFields(
  block: DownloadAreaBlock,
): MissingDownloadSelectionField[] {
  const missingFields: MissingDownloadSelectionField[] = [];

  if (isEmptyAreaBlock(block)) {
    missingFields.push("area");
  }
  if (block.projectionCodes.length === 0) missingFields.push("projection");
  if (block.formatNames.length === 0) missingFields.push("format");

  return missingFields;
}

export function getMissingDownloadSelectionFields(
  selection: DownloadSelection,
): MissingDownloadSelectionField[] {
  const missingFields = new Set<MissingDownloadSelectionField>();

  for (const block of selection.areaBlocks) {
    for (const field of getMissingAreaBlockFields(block)) {
      missingFields.add(field);
    }
  }

  return Array.from(missingFields);
}

// Nedlastings-API-et forventer dette spesifikke, ikke-ekte området (ikke en
// kode fra det vanlige områdekodeverket) for å vite at bestillingen er et
// tegnet område og at "coordinates" skal brukes til å klippe, i stedet for å
// levere et forhåndsdefinert område i sin helhet. Verdien er hentet fra
// hvordan gammel løsning gjorde det samme (code: "Kart", type: "polygon").
const POLYGON_AREA: DownloadOrderAreaInput = {
  code: "Kart",
  name: "Valgt fra kart",
  type: "polygon",
};

function resolveOrderAreas(
  options: DownloadOptions | null,
  block: DownloadAreaBlock,
  availability: DownloadAreaBlockAvailability,
): DownloadOrderAreaInput[] {
  if (block.polygon) return [POLYGON_AREA];

  if (block.gridCellCodes.length > 0) {
    // Sender alle oppføringer for valgte ruter, også duplikater med ulik
    // type (f.eks. DTM sjø), slik gammel løsning gjorde
    const gridCellCodeSet = new Set(block.gridCellCodes);
    return (options?.areas ?? [])
      .filter((option) => gridCellCodeSet.has(option.area.code))
      .map(toDownloadOrderArea);
  }

  return availability.selectedArea
    ? [toDownloadOrderArea(availability.selectedArea)]
    : [];
}

function createOrderItemForBlock(
  uuid: string,
  options: DownloadOptions | null,
  block: DownloadAreaBlock,
): DownloadOrderItemInput | null {
  const availability = resolveAreaBlockAvailability(options, block);
  const areas = resolveOrderAreas(options, block, availability);
  if (areas.length === 0) return null;

  const projectionCodeSet = new Set(block.projectionCodes);
  const projections = availability.projectionOptions.filter((candidate) =>
    projectionCodeSet.has(candidate.code),
  );
  const formats = availability.formatOptions.filter((format) =>
    block.formatNames.includes(format.name),
  );

  if (projections.length === 0 || formats.length === 0) return null;

  return {
    uuid,
    areas,
    projections: projections.map(toDownloadOrderProjection),
    formats: formats.map((format) => ({ name: format.name })),
    ...(block.polygon ? { coordinates: block.polygon } : {}),
  };
}

export function createDownloadOrderItems(
  uuid: string,
  options: DownloadOptions | null,
  selection: DownloadSelection,
): DownloadOrderItemInput[] {
  return selection.areaBlocks.flatMap((block) => {
    const item = createOrderItemForBlock(uuid, options, block);
    return item ? [item] : [];
  });
}

function toDownloadOrderArea(
  option: DownloadAreaOption,
): DownloadOrderAreaInput {
  const { code, name, type } = option.area;
  return { code, name, type };
}

function toDownloadOrderProjection(
  projection: DownloadProjectionOption,
): DownloadOrderProjectionInput {
  const { code, name, codespace } = projection;
  return { code, name, codespace };
}

export function getAreaSuggestionOptions(
  areas: DownloadAreaOption[],
  areaTypeLabels: Record<string, string>,
): { label: string; value: string }[] {
  return areas.map(({ area }) => {
    const areaType = area.type
      ? (areaTypeLabels[area.type] ?? area.type)
      : null;

    return {
      label: areaType ? `${area.name} (${areaType})` : area.name,
      value: area.code,
    };
  });
}
