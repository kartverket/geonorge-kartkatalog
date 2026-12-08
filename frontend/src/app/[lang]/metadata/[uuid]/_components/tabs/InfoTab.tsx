import { Heading } from "@kv-designsystem/react";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import accordionGroupStyles from "@/app/[lang]/metadata/[uuid]/_components/shared/AccordionGroup.module.css";
import { DetailAccordion } from "@/app/[lang]/metadata/[uuid]/_components/shared/DetailAccordion";
import type { Field } from "@/app/[lang]/metadata/[uuid]/_components/shared/FieldList";
import { FieldTable } from "@/app/[lang]/metadata/[uuid]/_components/shared/FieldTable";
import { TabPanel } from "@/app/[lang]/metadata/[uuid]/_components/shared/TabPanel";
import styles from "@/app/[lang]/metadata/[uuid]/_components/tabs/InfoTab.module.css";
import {
  getVisibleFields,
  hasVisibleFields,
} from "@/app/[lang]/metadata/[uuid]/_utils/tableContent";
import { formatDateNumeric } from "@/app/[lang]/metadata/[uuid]/_utils/utils";
import { MarkdownText } from "@/components/MarkdownText/MarkdownText";
import type { Locale } from "@/lib/i18n";
import { type Dictionary, format } from "@/lib/i18n/dictionary";
import type {
  ConformanceItem,
  ProductBoundingBox,
  ProductConstraints,
  ProductMetadata,
  ProductValidityPeriod,
} from "@/lib/schemas/product";

type InfoTexts = Dictionary["productPage"]["info"];
type ConformanceTexts = Dictionary["productPage"]["conformance"];

export async function InfoTab({ metadata }: { metadata: ProductMetadata }) {
  const {
    hierarchyLevel,
    abstractText: abstract,
    specificUsage,
    purpose,
    processHistory,
    supplementalDescription,
    helpUrl,
    datePublished,
    dateUpdated,
    dateMetadataUpdated,
    validityPeriod,
    geographicAreas,
    boundingBox,
    cloudCoverPercentage,
    collaborationAndLaws,
    datasetLanguage,
    namespace,
    datasetId,
    qualitySpecifications,
    dataQualityMeasures,
  } = metadata;
  const constraints = {
    ...metadata.constraints,
    securityConstraints: metadata.securityClassification,
  };
  const [dictionary, locale] = await Promise.all([
    getDictionary(),
    getLocale(),
  ]);
  const { productTypesDefinite } = dictionary;
  const t = dictionary.productPage.info;

  return (
    <TabPanel value="info">
      {abstract && (
        <div className={styles.headingGroup}>
          <Heading data-size="xs">
            {format(t.about, {
              type: hierarchyLevel
                ? productTypesDefinite[hierarchyLevel]
                : productTypesDefinite.default,
            })}
          </Heading>
          <MarkdownText>{abstract}</MarkdownText>
        </div>
      )}
      <div className={accordionGroupStyles.accordionGroup}>
        <UsageAccordion t={t} specificUsage={specificUsage} purpose={purpose} />
        <WhenAndWhereAccordion
          t={t}
          locale={locale}
          datePublished={datePublished}
          dateUpdated={dateUpdated}
          dateMetadataUpdated={dateMetadataUpdated}
          validityPeriod={validityPeriod}
          geographicAreas={geographicAreas}
          boundingBox={boundingBox}
          cloudCoverPercentage={cloudCoverPercentage}
        />
        <HelpAccordion
          t={t}
          supplementalDescription={supplementalDescription}
          helpUrl={helpUrl}
        />
        <LicenseAccordion t={t} constraints={constraints} />
        <ProcessHistoryAccordion t={t} processHistory={processHistory} />
        <DetailedInfoAccordion
          t={t}
          collaborationAndLaws={collaborationAndLaws}
          datasetLanguage={datasetLanguage}
          namespace={namespace}
          datasetId={datasetId}
        />
        <ConformanceAccordion
          title={t.conformance}
          locale={locale}
          texts={dictionary.productPage.conformance}
          conformance={{ qualitySpecifications, dataQualityMeasures }}
        />
      </div>
    </TabPanel>
  );
}

function DetailedInfoAccordion({
  t,
  collaborationAndLaws,
  datasetLanguage,
  namespace,
  datasetId,
}: { t: InfoTexts } & Pick<
  ProductMetadata,
  "collaborationAndLaws" | "datasetLanguage" | "namespace" | "datasetId"
>) {
  const fields: Field[] = [
    { label: t.collaborationAndLaws, content: collaborationAndLaws.join(", ") },
    { label: t.datasetLanguage, content: datasetLanguage },
    { label: t.namespace, content: namespace },
    { label: t.datasetId, content: datasetId },
  ];

  if (!hasVisibleFields(fields)) return null;

  return (
    <DetailAccordion title={t.detailed}>
      <FieldTable fields={fields} />
    </DetailAccordion>
  );
}

function ConformanceAccordion({
  title,
  locale,
  texts: c,
  conformance: { qualitySpecifications, dataQualityMeasures },
}: {
  title: string;
  locale: Locale;
  texts: ConformanceTexts;
  conformance: ConformanceItem;
}) {
  const rows = [
    ...qualitySpecifications.map((item) => ({
      standard: item.title,
      date: item.date,
      value: item.pass === null ? null : item.pass ? c.pass : c.fail,
      justification: item.explanation,
    })),
    ...dataQualityMeasures.map((item) => ({
      standard: item.measureDescription,
      date: null,
      value: item.value == null ? null : String(item.value),
      justification: item.nameOfMeasure,
    })),
  ].filter((r) => r.standard || r.date || r.value || r.justification);

  if (rows.length === 0) return null;

  return (
    <DetailAccordion title={title}>
      <table className={`ds-table ${styles.conformanceTable}`}>
        <thead>
          <tr>
            <th>{c.standard}</th>
            <th className={styles.conformanceDate}>{c.date}</th>
            <th>{c.result}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.standard}|${r.date}|${r.value}|${r.justification}`}>
              <td>{r.standard}</td>
              <td className={styles.conformanceDate}>
                {formatDateNumeric(locale, r.date)}
              </td>
              <td>
                {r.value && <div>{r.value}</div>}
                {r.justification && <div>{r.justification}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </DetailAccordion>
  );
}

function UsageAccordion({
  t,
  specificUsage,
  purpose,
}: { t: InfoTexts } & Pick<ProductMetadata, "specificUsage" | "purpose">) {
  const showPurpose = !!purpose && purpose !== specificUsage;

  const title =
    specificUsage && showPurpose
      ? t.usageAndPurpose
      : specificUsage
        ? t.usage
        : t.purpose;

  const fields: Field[] = [
    {
      label: t.usage,
      content: specificUsage ? (
        <MarkdownText>{specificUsage}</MarkdownText>
      ) : null,
    },
    {
      label: t.purpose,
      content: showPurpose ? <MarkdownText>{purpose}</MarkdownText> : null,
    },
  ];

  if (!hasVisibleFields(fields)) return null;

  return (
    <DetailAccordion title={title}>
      <FieldTable fields={fields} />
    </DetailAccordion>
  );
}

function WhenAndWhereAccordion({
  t,
  locale,
  datePublished,
  dateUpdated,
  dateMetadataUpdated,
  validityPeriod,
  geographicAreas,
  boundingBox,
  cloudCoverPercentage,
}: { t: InfoTexts; locale: Locale } & Pick<
  ProductMetadata,
  | "datePublished"
  | "dateUpdated"
  | "dateMetadataUpdated"
  | "validityPeriod"
  | "geographicAreas"
  | "boundingBox"
  | "cloudCoverPercentage"
>) {
  const timeFields: Field[] = [
    {
      label: t.datePublished,
      content: formatDateNumeric(locale, datePublished),
    },
    { label: t.dateUpdated, content: formatDateNumeric(locale, dateUpdated) },
    {
      label: t.dateMetadataUpdated,
      content: formatDateNumeric(locale, dateMetadataUpdated),
    },
    {
      label: t.validityPeriod,
      content: formatValidityPeriod(t, locale, validityPeriod),
    },
  ];

  const spatialFields: Field[] = [
    {
      label: t.geographicArea,
      content: geographicAreas.length > 0 ? geographicAreas.join(", ") : null,
    },
    { label: t.coordinates, content: formatBoundingBox(t, boundingBox) },
    {
      label: t.cloudCover,
      content:
        cloudCoverPercentage !== null ? `${cloudCoverPercentage}%` : null,
    },
  ];

  const sections = [
    {
      title: t.temporal,
      fields: getVisibleFields(timeFields),
    },
    {
      title: t.spatial,
      fields: getVisibleFields(spatialFields),
    },
  ].filter((section) => section.fields.length > 0);

  if (sections.length === 0) return null;

  return (
    <DetailAccordion title={t.whenAndWhere}>
      {sections.map((section) => (
        <FieldTable
          key={section.title}
          title={section.title}
          fields={section.fields}
        />
      ))}
    </DetailAccordion>
  );
}

function formatValidityPeriod(
  t: InfoTexts,
  locale: Locale,
  period: ProductValidityPeriod | null,
) {
  const from = formatDateNumeric(locale, period?.from);
  const to = formatDateNumeric(locale, period?.to);
  if (from && to) return `${from} – ${to}`;
  if (from) return format(t.validFrom, { date: from });
  if (to) return format(t.validTo, { date: to });
  return null;
}

function formatBoundingBox(t: InfoTexts, box: ProductBoundingBox | null) {
  if (!box) return null;
  return format(t.boundingBox, {
    north: String(box.northBoundLatitude),
    south: String(box.southBoundLatitude),
    east: String(box.eastBoundLongitude),
    west: String(box.westBoundLongitude),
  });
}

function LicenseAccordion({
  t,
  constraints,
}: {
  t: InfoTexts;
  constraints: ProductConstraints;
}) {
  const {
    useLimitations,
    accessConstraints,
    useConstraints,
    otherConstraintsLink,
    otherConstraintsLinkText,
    securityConstraints,
  } = constraints;

  const fields: Field[] = [
    { label: t.useLimitations, content: useLimitations?.join(", ") },
    { label: t.accessConstraints, content: accessConstraints },
    { label: t.useConstraints, content: useConstraints },
    {
      label: t.licenseField,
      content: otherConstraintsLink && (
        <a
          href={otherConstraintsLink}
          target="_blank"
          rel="noopener noreferrer"
        >
          {otherConstraintsLinkText}
        </a>
      ),
    },
    { label: t.securityLevel, content: securityConstraints },
  ];

  if (!hasVisibleFields(fields)) return null;

  return (
    <DetailAccordion title={t.license}>
      <FieldTable fields={fields} />
    </DetailAccordion>
  );
}

function ProcessHistoryAccordion({
  t,
  processHistory,
}: { t: InfoTexts } & Pick<ProductMetadata, "processHistory">) {
  if (!processHistory) return null;

  return (
    <DetailAccordion title={t.processHistory}>
      <div className={accordionGroupStyles.detailText}>
        <MarkdownText>{processHistory}</MarkdownText>
      </div>
    </DetailAccordion>
  );
}

function HelpAccordion({
  t,
  supplementalDescription,
  helpUrl,
}: { t: InfoTexts } & Pick<
  ProductMetadata,
  "supplementalDescription" | "helpUrl"
>) {
  if (!supplementalDescription) return null;

  return (
    <DetailAccordion title={t.help}>
      <div className={accordionGroupStyles.detailText}>
        <MarkdownText>{supplementalDescription}</MarkdownText>
        {helpUrl && (
          <a
            href={helpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.helpLink}
          >
            {t.readMore}
          </a>
        )}
      </div>
    </DetailAccordion>
  );
}
