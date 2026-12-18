// Hva et datasett tilbyr: hvilke områder, ruter, projeksjoner og formater som kan velges.
// Leser bare DownloadOptions og endrer ingen valg.
import type { DownloadOptions } from "@/lib/schemas/download";

export type DownloadAreaOption = DownloadOptions["areas"][number];
export type DownloadProjectionOption =
  DownloadAreaOption["projections"][number];
export type DownloadFormat = DownloadProjectionOption["formats"][number];

// Det som avgjør hva som kan velges: område, polygon eller ruter, og valgte projeksjoner
export type AvailabilityQuery = {
  areaCode: string | null;
  polygon: string | null;
  gridCellCodes: string[];
  projectionCodes: string[];
};

export function getMatchingArea(
  options: DownloadOptions,
  areaCode: string | null,
): DownloadAreaOption | null {
  if (!areaCode) return null;
  return options.areas.find((option) => option.area.code === areaCode) ?? null;
}

// Noen rutenett (f.eks. DTM sjø) har samme rutenummer flere ganger i
// områdelisten, med ulike formater. Oppføringene slås sammen per rute.
export function getMatchingGridCells(
  options: DownloadOptions,
  gridCellCodes: string[],
): DownloadAreaOption[] {
  return gridCellCodes.flatMap((code) => {
    const entries = options.areas.filter((option) => option.area.code === code);
    if (entries.length === 0) return [];

    const projections = unionByKey(
      entries.map((entry) => entry.projections),
      (projection) => projection.code,
    ).map((projection) => ({
      ...projection,
      formats: unionByKey(
        entries.map(
          (entry) =>
            entry.projections.find(
              (candidate) => candidate.code === projection.code,
            )?.formats ?? [],
        ),
        (format) => format.name,
      ),
    }));

    return [{ ...entries[0], projections }];
  });
}

// Nedlastings-API-et forventer dette spesifikke, ikke-ekte området (ikke en
// kode fra det vanlige områdekodeverket) for å vite at bestillingen er et
// tegnet område og at "coordinates" skal brukes til å klippe, i stedet for å
// levere et forhåndsdefinert område i sin helhet. Verdien er hentet fra
// hvordan gammel løsning gjorde det samme (code: "Kart", type: "polygon").
export const POLYGON_AREA: DownloadAreaOption["area"] = {
  code: "Kart",
  name: "Valgt fra kart",
  type: "polygon",
};

// Tegnet område bruker projeksjonene og formatene fra projeksjonslisten. Mangler
// den eller er den tom, brukes det landsdekkende området (eller det første).
export function resolvePolygonReferenceArea(
  options: DownloadOptions,
): DownloadAreaOption | null {
  if (options.polygonProjections?.length) {
    return { area: POLYGON_AREA, projections: options.polygonProjections };
  }
  return (
    options.areas.find((option) => option.area.type === "landsdekkende") ??
    options.areas[0] ??
    null
  );
}

export function resolveProjectionOptions(areas: DownloadAreaOption[]) {
  if (areas.length === 0) return [];
  return intersectByKey(
    areas.map((area) => area.projections),
    (projection) => projection.code,
  );
}

export function resolveFormatOptions(
  areas: DownloadAreaOption[],
  projectionCodes: string[],
) {
  if (areas.length === 0 || projectionCodes.length === 0) return [];

  const formatLists = areas.flatMap((area) =>
    projectionCodes.map(
      (projectionCode) =>
        area.projections.find(
          (projection) => projection.code === projectionCode,
        )?.formats ?? [],
    ),
  );

  return intersectByKey(formatLists, (format) => format.name);
}

export type DownloadAreaBlockAvailability = {
  areaOptions: DownloadAreaOption[];
  selectedArea: DownloadAreaOption | null;
  projectionOptions: DownloadProjectionOption[];
  formatOptions: DownloadFormat[];
  supportsPolygonSelection: boolean;
  selectedGridCells: DownloadAreaOption[];
  gridSelectionLayer: string | null;
  maxAreaKm2: number | null;
};

export function resolveAreaBlockAvailability(
  options: DownloadOptions | null,
  block: AvailabilityQuery,
): DownloadAreaBlockAvailability {
  const areaOptions = sortAreaOptionsNationwideFirst(
    unionByKey([options?.areas ?? []], (option) => option.area.code),
  );
  // Felles for alle grenene under
  const optionsFields = {
    areaOptions,
    supportsPolygonSelection: options?.supportsPolygonSelection ?? false,
    gridSelectionLayer: options?.gridSelectionLayer ?? null,
    maxAreaKm2: options?.maxAreaKm2 ?? null,
  };

  if (block.polygon) {
    const referenceArea = options ? resolvePolygonReferenceArea(options) : null;
    const referenceAreas = referenceArea ? [referenceArea] : [];

    return {
      ...optionsFields,
      selectedArea: referenceArea,
      projectionOptions: resolveProjectionOptions(referenceAreas),
      formatOptions: resolveFormatOptions(
        referenceAreas,
        block.projectionCodes,
      ),
      selectedGridCells: [],
    };
  }

  if (block.gridCellCodes.length > 0) {
    const selectedGridCells = options
      ? getMatchingGridCells(options, block.gridCellCodes)
      : [];

    return {
      ...optionsFields,
      selectedArea: null,
      selectedGridCells,
      projectionOptions: resolveProjectionOptions(selectedGridCells),
      formatOptions: resolveFormatOptions(
        selectedGridCells,
        block.projectionCodes,
      ),
    };
  }

  const selectedArea = options
    ? getMatchingArea(options, block.areaCode)
    : null;
  const selectedAreas = selectedArea ? [selectedArea] : [];

  return {
    ...optionsFields,
    selectedArea,
    projectionOptions: resolveProjectionOptions(selectedAreas),
    formatOptions: resolveFormatOptions(selectedAreas, block.projectionCodes),
    selectedGridCells: [],
  };
}

// Noen datasett har registrert formatnavn med mellomrom, f.eks. "PPTX " og "PPTX",
// så vi sammenligner uten mellomrom i start og slutt.
export function formatKey(format: DownloadFormat): string {
  return format.name.trim();
}

function intersectByKey<T>(lists: T[][], key: (item: T) => string): T[] {
  if (lists.length === 0) return [];

  const [first, ...rest] = lists;
  const keySets = rest.map((list) => new Set(list.map(key)));

  return first.filter((item) => {
    const itemKey = key(item);
    return keySets.every((keys) => keys.has(itemKey));
  });
}

export function unionByKey<T>(lists: T[][], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const result: T[] = [];

  for (const list of lists) {
    for (const item of list) {
      const itemKey = key(item);
      if (seen.has(itemKey)) continue;
      seen.add(itemKey);
      result.push(item);
    }
  }

  return result;
}

export function sortAreaOptionsNationwideFirst(
  areas: DownloadAreaOption[],
): DownloadAreaOption[] {
  return [...areas].sort((a, b) => {
    const aIsNationwide = a.area.type === "landsdekkende" ? 0 : 1;
    const bIsNationwide = b.area.type === "landsdekkende" ? 0 : 1;
    return aIsNationwide - bIsNationwide;
  });
}
