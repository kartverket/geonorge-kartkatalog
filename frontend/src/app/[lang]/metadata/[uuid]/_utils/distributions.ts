import type { DownloadItem } from "@/app/_components/addToDownloads/downloadStorage";
import type { MapItem } from "@/app/_components/addToMap/mapStorage";
import {
  DISTRIBUTION_PROTOCOLS,
  isGeonorgeDownloadProtocol,
  isGeonorgeFileDownloadProtocol,
  isWmsDistributionProtocol,
} from "@/app/[lang]/metadata/[uuid]/_utils/distributionProtocols";
import type {
  DistributionGroup,
  LinkedDistribution,
  LinkedDistributions,
  ProductMetadata,
} from "@/lib/schemas/product";

type MapSource = {
  uuid: string;
  title: string;
  getCapabilitiesUrl: string;
};

type UrlRow = { label: string; url: string; formatNames: string[] };

export function getGroupFormatNames(
  entries: DistributionGroup["entries"],
): string[] {
  return [...new Set(entries.flatMap((entry) => entry.formatNames))];
}

export function buildUrlRows(
  entries: DistributionGroup["entries"],
  accessUrlLabel: string,
): UrlRow[] {
  const isSingleUrl = entries.length === 1;

  return entries.map((entry) => ({
    label:
      isSingleUrl || entry.formatNames.length === 0
        ? accessUrlLabel
        : entry.formatNames.join(", "),
    url: entry.url,
    formatNames: entry.formatNames,
  }));
}

function getPrimaryGroupUrl(
  group: DistributionGroup | undefined,
): string | null {
  return group?.entries[0]?.url ?? null;
}

export function getGeonorgeDownloadUrl(
  distributionGroups: DistributionGroup[],
): string | null {
  const group = distributionGroups.find((distributionGroup) =>
    isGeonorgeDownloadProtocol(distributionGroup.protocol),
  );
  const rawUrl = getPrimaryGroupUrl(group);

  if (!rawUrl) return null;

  const stripped = rawUrl.replace(/\/+$/, "");
  const lastSlash = stripped.lastIndexOf("/");
  return lastSlash !== -1 ? stripped.substring(0, lastSlash + 1) : stripped;
}

export function getGeonorgeFileDownloadUrl(
  distributionGroups: DistributionGroup[],
): string | null {
  const group = distributionGroups.find((distributionGroup) =>
    isGeonorgeFileDownloadProtocol(distributionGroup.protocol),
  );
  return getPrimaryGroupUrl(group);
}

export function toDownloadItem(
  distribution: LinkedDistribution,
): DownloadItem | null {
  if (!isGeonorgeDownloadProtocol(distribution.distributionProtocol)) {
    return null;
  }

  if (!distribution.distributionUrl) {
    return null;
  }

  return {
    accessType: distribution.accessState,
    uuid: distribution.uuid,
    name: distribution.title ?? "-",
    organizationName: distribution.organization,
    distributionUrl: distribution.distributionUrl,
  };
}

type SeriesInfo = {
  hierarchyLevel: string | null;
  seriesType: string | null;
};

export function isThematicSeries(product: SeriesInfo): boolean {
  return (
    product.hierarchyLevel === "series" &&
    product.seriesType === "series_thematic"
  );
}

export type SeriesDownloads = {
  thematicSeriesDownloadItem: DownloadItem | null;
  downloadableSeriesMembers: DownloadItem[];
};

// Medlemmene av en tematisk serie lastes ikke ned enkeltvis, siden serien selv
// allerede er én nedlastbar fil.
export function getSeriesDownloads(
  metadata: SeriesInfo,
  linkedDistributions: LinkedDistributions,
): SeriesDownloads {
  return {
    thematicSeriesDownloadItem:
      getThematicParentSeriesDownloadItem(linkedDistributions),
    downloadableSeriesMembers: isThematicSeries(metadata)
      ? []
      : getDownloadableSeriesMembers(linkedDistributions),
  };
}

function getDownloadableSeriesMembers(
  linkedDistributions: LinkedDistributions,
): DownloadItem[] {
  return linkedDistributions.seriesMembers.flatMap((distribution) => {
    const downloadItem = toDownloadItem(distribution);
    return downloadItem ? [downloadItem] : [];
  });
}

// Et medlem av en tematisk serie gir samme fil som serien selv, så nedlasting
// fra medlemmets side skal legge til serien i stedet
function getThematicParentSeriesDownloadItem(
  linkedDistributions: LinkedDistributions,
): DownloadItem | null {
  const thematicSeries = linkedDistributions.parentSeries.find(
    (series) => series.seriesType === "series_thematic",
  );
  return thematicSeries ? toDownloadItem(thematicSeries) : null;
}

export function getDownloadItem(
  metadata: ProductMetadata,
  uuid: string,
): DownloadItem | null {
  if (metadata.hierarchyLevel !== "dataset" && !isThematicSeries(metadata)) {
    return null;
  }

  return {
    accessType: metadata.accessState,
    uuid,
    name: metadata.title,
    organizationName: metadata.organization,
    distributionUrl: getGeonorgeDownloadUrl(metadata.distributionGroups),
  };
}

function getDirectWmsMapSource(
  distributionGroups: DistributionGroup[],
  uuid: string,
  title: string,
): MapSource | null {
  const group = distributionGroups.find((distributionGroup) =>
    isWmsDistributionProtocol(distributionGroup.protocol),
  );
  const rawUrl = getPrimaryGroupUrl(group);

  if (!rawUrl) return null;

  return {
    uuid,
    title,
    getCapabilitiesUrl: rawUrl,
  };
}

function getLinkedWmsMapSource(
  linkedDistributions: LinkedDistributions,
): MapSource | null {
  const candidates = [
    ...linkedDistributions.viewServices,
    ...linkedDistributions.parentService,
    ...linkedDistributions.serviceLayers,
  ];

  const firstMatch = candidates.find(
    (distribution) =>
      isWmsDistributionProtocol(distribution.distributionProtocol) &&
      distribution.getCapabilitiesUrl,
  );

  if (!firstMatch?.getCapabilitiesUrl) return null;

  return {
    uuid: firstMatch.uuid,
    title: firstMatch.title ?? "-",
    getCapabilitiesUrl: firstMatch.getCapabilitiesUrl,
  };
}

export function getMapItem(
  metadata: ProductMetadata,
  linkedDistributions: LinkedDistributions,
  uuid: string,
): MapItem | null {
  const mapSource =
    getDirectWmsMapSource(metadata.distributionGroups, uuid, metadata.title) ??
    getLinkedWmsMapSource(linkedDistributions);

  if (!mapSource) return null;

  return {
    addLayers: [],
    DistributionProtocol: DISTRIBUTION_PROTOCOLS.wms,
    Uuid: mapSource.uuid,
    Title: mapSource.title,
    GetCapabilitiesUrl: mapSource.getCapabilitiesUrl,
  };
}
