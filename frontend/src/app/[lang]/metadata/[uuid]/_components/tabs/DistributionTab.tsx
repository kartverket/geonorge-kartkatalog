import { Heading } from "@kv-designsystem/react";
import AddToDownloadsButton from "@/app/_components/addToDownloads/AddToDownloadsButton";
import type { DownloadItem } from "@/app/_components/addToDownloads/downloadStorage";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { DistributionDetailActionButton } from "@/app/[lang]/metadata/[uuid]/_components/DistributionDetailActionButton";
import { LinkedDistributionsSection } from "@/app/[lang]/metadata/[uuid]/_components/LinkedDistributionsSection";
import accordionGroupStyles from "@/app/[lang]/metadata/[uuid]/_components/shared/AccordionGroup.module.css";
import { DetailAccordion } from "@/app/[lang]/metadata/[uuid]/_components/shared/DetailAccordion";
import { FieldList } from "@/app/[lang]/metadata/[uuid]/_components/shared/FieldList";
import { TabPanel } from "@/app/[lang]/metadata/[uuid]/_components/shared/TabPanel";
import { UrlLink } from "@/app/[lang]/metadata/[uuid]/_components/shared/UrlLink";
import { isGeonorgeDownloadProtocol } from "@/app/[lang]/metadata/[uuid]/_utils/distributionProtocols";
import {
  buildUrlRows,
  getGroupFormatNames,
  getSeriesDownloads,
  type SeriesDownloads,
} from "@/app/[lang]/metadata/[uuid]/_utils/distributions";
import { hasVisibleFields } from "@/app/[lang]/metadata/[uuid]/_utils/tableContent";
import { formatDate } from "@/app/[lang]/metadata/[uuid]/_utils/utils";
import type { Locale } from "@/lib/i18n";
import { type Dictionary, format } from "@/lib/i18n/dictionary";
import type { HierarchyLevel } from "@/lib/schemas/common";
import type {
  DistributionGroup,
  LinkedDistributions,
  ProductMetadata,
  ReferenceSystem,
} from "@/lib/schemas/product";
import { LOCATIONS } from "@/posthog/posthog";
import styles from "./DistributionTab.module.css";

type DistributionTexts = Dictionary["productPage"]["distribution"];

type ProductInfo = {
  uuid: string;
  title: string;
  organizationName: string | null;
  hierarchyLevel: HierarchyLevel | null;
  seriesType: string | null;
  accessState: "restricted" | "open" | "protected" | null;
  referenceSystems: ReferenceSystem[];
  dateUpdated: string | null;
  maintenanceFrequency: string | null;
};

export async function DistributionTab({
  uuid,
  metadata,
  linkedDistributions: linkedDistributionsPromise,
}: {
  uuid: string;
  metadata: ProductMetadata;
  linkedDistributions: Promise<LinkedDistributions>;
}) {
  const [linkedDistributions, dictionary, locale] = await Promise.all([
    linkedDistributionsPromise,
    getDictionary(),
    getLocale(),
  ]);
  const t = dictionary.productPage.distribution;
  const product: ProductInfo = {
    uuid,
    title: metadata.title,
    organizationName: metadata.organization,
    hierarchyLevel: metadata.hierarchyLevel,
    seriesType: metadata.seriesType,
    accessState: metadata.accessState,
    referenceSystems: metadata.referenceSystems,
    dateUpdated: metadata.dateUpdated,
    maintenanceFrequency: metadata.maintenanceFrequency,
  };
  const seriesDownloads = getSeriesDownloads(metadata, linkedDistributions);

  const groups = metadata.distributionGroups;
  const visibleGroups = groups
    .map((group) => getGroupContent(t, locale, product, group))
    .filter((content) => hasVisibleFields(content.fields));
  const showSeriesDownload =
    !groups.some((group) => isGeonorgeDownloadProtocol(group.protocol)) &&
    seriesDownloads.downloadableSeriesMembers.length > 0;
  const hasAccess = visibleGroups.length > 0 || showSeriesDownload;
  const { productTypesDefinite } = dictionary;
  const productLabel = product.hierarchyLevel
    ? productTypesDefinite[product.hierarchyLevel]
    : productTypesDefinite.default;
  return (
    <TabPanel value="distribution">
      {hasAccess && (
        <>
          <Heading data-size="xs">
            {format(t.heading, { type: productLabel })}
          </Heading>
          <div className={accordionGroupStyles.accordionGroup}>
            {visibleGroups.map((content, i) => {
              const key = `${i}-${content.group.protocolName}`;
              return (
                <DistributionGroupAccordion
                  key={key}
                  t={t}
                  product={product}
                  content={content}
                  seriesDownloads={seriesDownloads}
                />
              );
            })}
            {showSeriesDownload && (
              <SeriesDownloadAccordion
                t={t}
                uuid={product.uuid}
                title={product.title}
                items={seriesDownloads.downloadableSeriesMembers}
              />
            )}
          </div>
        </>
      )}
      <LinkedDistributionsSection linkedDistributions={linkedDistributions} />
    </TabPanel>
  );
}

type GroupContent = ReturnType<typeof getGroupContent>;

function getGroupContent(
  t: DistributionTexts,
  locale: Locale,
  product: ProductInfo,
  group: DistributionGroup,
) {
  const urlRows = buildUrlRows(group.entries, t.accessUrl);
  const formatNames = getGroupFormatNames(group.entries);
  const units = group.unitsOfDistribution
    ?.split(",")
    .map((unit) => unit.trim())
    .filter(Boolean);

  const fields = [
    { label: t.description, content: group.protocolDescription },
    ...urlRows.map((row) => ({
      label: row.label,
      content: (
        <UrlLink
          url={row.url}
          protocol={group.protocol}
          protocolName={group.protocolName}
          format={row.formatNames.join(", ")}
          urlLabel={row.label}
        />
      ),
    })),
    {
      label: t.formats,
      content: formatNames.length > 0 && (
        <Tags values={formatNames} color="info" />
      ),
    },
    {
      label: t.maintenanceFrequency,
      content: product.maintenanceFrequency,
    },
    {
      label: t.dateUpdated,
      content: product.dateUpdated && formatDate(locale, product.dateUpdated),
    },
    {
      label: t.unitsOfDistribution,
      content: units && units.length > 0 && <Tags values={units} />,
    },
    {
      label: t.referenceSystem,
      content: product.referenceSystems.length > 0 && (
        <span className={styles.tags}>
          {product.referenceSystems.map((rs, i) => (
            <span
              className="ds-tag"
              key={rs.code ?? i}
              title={rs.code ?? undefined}
            >
              {rs.title || rs.code}
            </span>
          ))}
        </span>
      ),
    },
  ];

  return { group, urlRows, formatNames, fields };
}

function DistributionGroupAccordion({
  t,
  product,
  content: { group, urlRows, formatNames, fields },
  seriesDownloads,
}: {
  t: DistributionTexts;
  product: ProductInfo;
  content: GroupContent;
  seriesDownloads: SeriesDownloads;
}) {
  return (
    <DetailAccordion
      title={group.protocolName ?? t.unknownProtocol}
      actionButton={
        <DistributionDetailActionButton
          uuid={product.uuid}
          title={product.title}
          organizationName={product.organizationName}
          hierarchyLevel={product.hierarchyLevel}
          seriesType={product.seriesType}
          accessState={product.accessState}
          group={group}
          formatNames={formatNames}
          urlLabel={urlRows[0]?.label ?? t.accessUrl}
          thematicSeriesDownloadItem={
            seriesDownloads.thematicSeriesDownloadItem
          }
          downloadableSeriesMembers={seriesDownloads.downloadableSeriesMembers}
        />
      }
    >
      <FieldList fields={fields} />
    </DetailAccordion>
  );
}

function SeriesDownloadAccordion({
  t,
  uuid,
  title,
  items,
}: {
  t: DistributionTexts;
  uuid: string;
  title: string;
  items: DownloadItem[];
}) {
  return (
    <DetailAccordion
      title={t.geonorgeDownload}
      actionButton={
        <AddToDownloadsButton
          trackingItem={{ uuid, name: title }}
          items={items}
          size="sm"
          variant="secondary"
          location={LOCATIONS.MetadataPageTabs}
          preventAccordionToggle
        />
      }
    >
      <FieldList
        fields={[
          {
            label: t.description,
            content: format(t.seriesDownloadDescription, {
              count: items.length,
            }),
          },
        ]}
      />
    </DetailAccordion>
  );
}

function Tags({ values, color }: { values: string[]; color?: string }) {
  return (
    <span className={styles.tags} data-color={color}>
      {values.map((value) => (
        <span className="ds-tag" key={value}>
          {value}
        </span>
      ))}
    </span>
  );
}
