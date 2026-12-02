"use client";

import { Button, Heading } from "@kv-designsystem/react";
import { useState } from "react";
import { DatasetCard } from "@/app/_components/DatasetCard/DatasetCard";
import { useDictionary } from "@/components/I18nProvider";
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format } from "@/lib/i18n/dictionary";
import type {
  LinkedDistribution,
  LinkedDistributions,
} from "@/lib/schemas/product";
import type { DatasetCardData } from "@/lib/types/dataset";
import { LOCATIONS, trackClick } from "@/posthog/posthog";
import styles from "./LinkedDistributionsSection.module.css";

type LinkedTexts = Dictionary["productPage"]["linked"];

const PAGE_SIZE = 4;

function toDatasetCardData(d: LinkedDistribution): DatasetCardData {
  return {
    uuid: d.uuid,
    title: d.title ?? "-",
    organization: d.organization,
    thumbnailUrl: d.thumbnailUrl,
    distributionUrl: d.distributionUrl,
    distributionProtocol: d.distributionProtocol,
    getCapabilitiesUrl: d.getCapabilitiesUrl,
    showMapLink: d.showMapLink,
    mapCapabilitiesUrl: d.mapCapabilitiesUrl,
    accessState: d.accessState,
    hierarchyLevel: d.hierarchyLevel,
    seriesType: d.seriesType,
    thematicSeriesDownloadItem: d.thematicSeriesDownloadItem,
    fileDownloadUrl: null,
  };
}

function joinDistributions(items: string[], and: string) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

function getLinkedDistributionsHeading(
  t: LinkedTexts,
  conjunction: string,
  {
    hasDatasets,
    hasServices,
    hasServiceLayers,
    hasApplications,
  }: {
    hasDatasets: boolean;
    hasServices: boolean;
    hasServiceLayers: boolean;
    hasApplications: boolean;
  },
) {
  const categories: string[] = [];
  if (hasDatasets) categories.push(t.datasets);
  if (hasServices) categories.push(t.services);
  if (hasServiceLayers) categories.push(t.serviceLayers);
  if (hasApplications) categories.push(t.applications);

  return format(t.heading, {
    list: joinDistributions(categories, conjunction),
  });
}

function DistributionGroup({
  heading,
  items,
}: {
  heading: string;
  items: LinkedDistribution[];
}) {
  const { common } = useDictionary();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  if (items.length === 0) return null;

  const visible = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;
  const canCollapse = !hasMore && items.length > PAGE_SIZE;

  return (
    <div className={styles.group}>
      <Heading data-size="2xs" className={styles.subHeading}>
        {heading}
      </Heading>
      <div className={styles.cardGrid}>
        {visible.map((d) => (
          <DatasetCard
            key={d.uuid}
            {...toDatasetCardData(d)}
            analyticsLocation={LOCATIONS.MetadataPageLinkedDistributions}
          />
        ))}
      </div>
      {hasMore && (
        <Button
          variant="secondary"
          data-size="sm"
          className={styles.loadMoreButton}
          onClick={() => {
            trackClick(
              "show-all-linked-distributions",
              LOCATIONS.MetadataPageLinkedDistributions,
              {
                heading,
                totalItems: items.length,
              },
            );
            setVisibleCount(items.length);
          }}
        >
          {common.showAll}
        </Button>
      )}
      {canCollapse && (
        <Button
          variant="secondary"
          data-size="sm"
          className={styles.loadMoreButton}
          onClick={() => {
            trackClick(
              "hide-linked-distributions",
              LOCATIONS.MetadataPageLinkedDistributions,
              {
                heading,
                totalItems: items.length,
              },
            );
            setVisibleCount(PAGE_SIZE);
          }}
        >
          {common.hide}
        </Button>
      )}
    </div>
  );
}

export function LinkedDistributionsSection({
  linkedDistributions,
}: {
  linkedDistributions: LinkedDistributions;
}) {
  const dict = useDictionary();
  const t = dict.productPage.linked;
  const applications = linkedDistributions?.applications ?? [];
  const viewServices = linkedDistributions?.viewServices ?? [];
  const downloadServices = linkedDistributions?.downloadServices ?? [];
  const seriesMembers = linkedDistributions?.seriesMembers ?? [];
  const parentSeries = linkedDistributions?.parentSeries ?? [];
  const relatedDatasets = linkedDistributions?.relatedDatasets ?? [];
  const serviceLayers = linkedDistributions?.serviceLayers ?? [];
  const parentService = linkedDistributions?.parentService ?? [];

  const hasDatasets =
    seriesMembers.length > 0 ||
    parentSeries.length > 0 ||
    relatedDatasets.length > 0;

  const hasServices = viewServices.length > 0 || downloadServices.length > 0;

  const hasServiceLayers = serviceLayers.length > 0 || parentService.length > 0;

  const hasApplications = applications.length > 0;

  const heading = getLinkedDistributionsHeading(t, dict.common.and, {
    hasDatasets,
    hasServices,
    hasServiceLayers,
    hasApplications,
  });

  if (
    applications.length === 0 &&
    viewServices.length === 0 &&
    downloadServices.length === 0 &&
    seriesMembers.length === 0 &&
    parentSeries.length === 0 &&
    relatedDatasets.length === 0 &&
    serviceLayers.length === 0 &&
    parentService.length === 0
  ) {
    return null;
  }

  return (
    <div className={styles.wrapper}>
      <Heading data-size="xs" className={styles.heading}>
        {heading}
      </Heading>
      <DistributionGroup
        heading={t.seriesMembersHeading}
        items={seriesMembers}
      />
      <DistributionGroup heading={t.parentSeriesHeading} items={parentSeries} />
      <DistributionGroup
        heading={t.relatedDatasetsHeading}
        items={relatedDatasets}
      />
      <DistributionGroup heading={t.applicationsHeading} items={applications} />
      <DistributionGroup heading={t.viewServicesHeading} items={viewServices} />
      <DistributionGroup
        heading={t.downloadServicesHeading}
        items={downloadServices}
      />
      <DistributionGroup
        heading={t.serviceLayersHeading}
        items={serviceLayers}
      />
      <DistributionGroup
        heading={t.parentServiceHeading}
        items={parentService}
      />
    </div>
  );
}
