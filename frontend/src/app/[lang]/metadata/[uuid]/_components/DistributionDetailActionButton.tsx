import { DownloadIcon, ExternalLinkIcon } from "@navikt/aksel-icons";
import AddToDownloadsButton from "@/app/_components/addToDownloads/AddToDownloadsButton";
import type { DownloadItem } from "@/app/_components/addToDownloads/downloadStorage";
import { getDictionary } from "@/app/[lang]/dictionaries";
import { CopyButton } from "@/app/[lang]/metadata/[uuid]/_components/CopyButton";
import { DistributionActionLinkButton } from "@/app/[lang]/metadata/[uuid]/_components/DistributionActionLinkButton";
import {
  isCopyableDistributionProtocol,
  isDirectDownloadPageProtocol,
  isGeonorgeDownloadProtocol,
  isGeonorgeFileDownloadProtocol,
} from "@/app/[lang]/metadata/[uuid]/_utils/distributionProtocols";
import {
  getGeonorgeDownloadUrl,
  isThematicSeries,
} from "@/app/[lang]/metadata/[uuid]/_utils/distributions";
import type { AccessState } from "@/lib/schemas/common";
import type { DistributionGroup } from "@/lib/schemas/product";
import { LOCATIONS } from "@/posthog/posthog";

export async function DistributionDetailActionButton({
  uuid,
  title,
  organizationName,
  hierarchyLevel,
  seriesType,
  accessState,
  group,
  formatNames,
  urlLabel,
  thematicSeriesDownloadItem,
  downloadableSeriesMembers,
}: {
  uuid: string;
  title: string;
  organizationName: string | null;
  hierarchyLevel: string | null;
  seriesType: string | null;
  accessState: AccessState | null;
  group: DistributionGroup;
  formatNames: string[];
  urlLabel: string;
  thematicSeriesDownloadItem: DownloadItem | null;
  downloadableSeriesMembers: DownloadItem[];
}) {
  if (
    isGeonorgeDownloadProtocol(group.protocol) &&
    downloadableSeriesMembers.length > 0
  ) {
    return (
      <AddToDownloadsButton
        trackingItem={{ uuid, name: title }}
        items={downloadableSeriesMembers}
        size="sm"
        variant="secondary"
        location={LOCATIONS.MetadataPageTabs}
        preventAccordionToggle
      />
    );
  }

  const firstUrl = group.entries[0]?.url ?? null;
  const { common, productPage } = await getDictionary();
  const t = productPage.actions;

  if (!firstUrl) return null;

  const trackingProperties = {
    protocol: group.protocol,
    protocolName: group.protocolName,
    format: formatNames.join(", "),
    urlLabel,
  };

  const canDownloadDirectly =
    hierarchyLevel === "dataset" ||
    isThematicSeries({ hierarchyLevel, seriesType });

  if (
    isGeonorgeDownloadProtocol(group.protocol) &&
    thematicSeriesDownloadItem
  ) {
    return (
      <AddToDownloadsButton
        items={[thematicSeriesDownloadItem]}
        size="sm"
        location={LOCATIONS.MetadataPageTabs}
        variant="secondary"
        preventAccordionToggle
      />
    );
  }

  if (isGeonorgeDownloadProtocol(group.protocol) && canDownloadDirectly) {
    return (
      <AddToDownloadsButton
        items={[
          {
            accessType: accessState,
            uuid,
            name: title,
            organizationName,
            distributionUrl: getGeonorgeDownloadUrl([group]),
          },
        ]}
        size="sm"
        location={LOCATIONS.MetadataPageTabs}
        variant="secondary"
        preventAccordionToggle
      />
    );
  }

  if (isGeonorgeFileDownloadProtocol(group.protocol)) {
    return (
      <DistributionActionLinkButton
        size="sm"
        href={firstUrl}
        icon={<DownloadIcon aria-hidden />}
        title={common.download}
        eventName="download-file-distribution-from-accordion-summary"
        trackingProperties={trackingProperties}
      />
    );
  }

  if (isDirectDownloadPageProtocol(group.protocol)) {
    return (
      <DistributionActionLinkButton
        size="sm"
        href={firstUrl}
        icon={<ExternalLinkIcon aria-hidden />}
        title={t.openWebsite}
        eventName="open-download-distribution-from-accordion-summary"
        trackingProperties={trackingProperties}
      />
    );
  }

  if (isCopyableDistributionProtocol(group.protocol)) {
    return (
      <CopyButton
        size="sm"
        url={firstUrl}
        eventName="copy-distribution-link-from-accordion-summary"
        trackingProperties={trackingProperties}
        preventAccordionToggle
      />
    );
  }

  return null;
}
