import type { Metadata } from "next";
import { Suspense } from "react";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { ContactInfoCard } from "@/app/[lang]/metadata/[uuid]/_components/ContactInfoCard";
import ProductAlert from "@/app/[lang]/metadata/[uuid]/_components/ProductAlert";
import { ProductTabsSection } from "@/app/[lang]/metadata/[uuid]/_components/tabs/ProductTabsSection";
import {
  decodeRouteUuid,
  getAlertDetailsUrl,
} from "@/app/[lang]/metadata/[uuid]/_utils/productPage";
import {
  getRelevantAlerts,
  getUniqueItemsFromListByKey,
} from "@/app/[lang]/metadata/[uuid]/_utils/utils";
import {
  getLinkedDistributions,
  getMetadata,
  getProductAlerts,
} from "@/app/api";
import type { LinkedDistributions } from "@/lib/schemas/product";
import { DatasetStructuredData } from "./_components/DatasetStructuredData";
import { ProductActions } from "./_components/ProductActions";
import { ProductHeader } from "./_components/ProductHeader";
import { ProductMeta } from "./_components/ProductMeta";
import { ProductThumbnail } from "./_components/ProductThumbnail";
import { ScrollToTopOnReload } from "./_components/ScrollToTopOnReload";
import { ProductTabsSkeleton } from "./_components/Skeletons";
import styles from "./page.module.css";

// TODO: kunne fallbacken vært null i stedet for et tomt linked distribution-element?
const EMPTY_LINKED_DISTRIBUTIONS: LinkedDistributions = {
  applications: [],
  viewServices: [],
  downloadServices: [],
  seriesMembers: [],
  parentSeries: [],
  relatedDatasets: [],
  serviceLayers: [],
  parentService: [],
};

// Setter metadatatittel så det bla vises i faner
export async function generateMetadata({
  params,
}: {
  params: Promise<{ uuid: string }>;
}): Promise<Metadata> {
  const { uuid: rawUuid } = await params;
  const uuid = decodeRouteUuid(rawUuid);
  const locale = await getLocale();
  const [metadata, dictionary] = await Promise.all([
    getMetadata(uuid, true, locale),
    getDictionary(),
  ]);
  const pageTitle = metadata?.title || dictionary.metadata.title;
  return { title: pageTitle };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const { uuid: rawUuid } = await params;
  const uuid = decodeRouteUuid(rawUuid);
  const locale = await getLocale();
  // Startes før metadata hentes og awaites ikke her: siden vises straks, og
  // delene som trenger koblede distribusjoner strømmes inn bak <Suspense>.
  const linkedDistributions = getLinkedDistributions(uuid, locale).catch(
    (error: unknown): LinkedDistributions => {
      console.error("Kunne ikke laste koblede distribusjoner", error);
      return EMPTY_LINKED_DISTRIBUTIONS;
    },
  );
  const alertsPromise = getProductAlerts(uuid).catch((error: unknown) => {
    console.error("Kunne ikke laste varsler", error);
    return null;
  });
  const metadata = await getMetadata(uuid, true, locale);
  const alerts = await alertsPromise;
  const relevantAlerts = getRelevantAlerts(alerts);
  const alertsWithDetailsUrl = relevantAlerts.map((alert) => ({
    ...alert,
    detailsUrl: getAlertDetailsUrl(alert.label, alert.systemId),
  }));

  return (
    <div className={styles.content}>
      <DatasetStructuredData uuid={uuid} metadata={metadata} />
      <ScrollToTopOnReload />
      <ProductHeader
        title={metadata.title}
        organizations={Array.from(
          new Set(
            [
              metadata.contactOwner?.organization,
              metadata.contactPublisher?.organization,
              metadata.contactMetadata?.organization,
            ].filter((organization): organization is string => !!organization),
          ),
        )}
        access={metadata.accessState}
      />
      {alertsWithDetailsUrl.length > 0 && (
        <ProductAlert
          alerts={alertsWithDetailsUrl}
          hierarchyLevel={metadata.hierarchyLevel}
        />
      )}
      <div className={styles.metaRow}>
        <ProductThumbnail thumbnailUrl={metadata.thumbnailUrl} />
        <ProductMeta
          spatialScope={metadata.spatialScope}
          representation={metadata.spatialRepresentation}
          maintenanceFrequency={metadata.maintenanceFrequency}
          resolutionScale={metadata.resolutionScale}
          themes={getUniqueItemsFromListByKey(
            [...metadata.nationalKeywords, ...metadata.keywordsTheme],
            "keywordValue",
          )}
          formats={getUniqueItemsFromListByKey(
            metadata.distributionFormats,
            "name",
          )}
          fairStatusPercent={metadata.fairStatusPercentFromMetadata}
          relevantCategories={[
            ...(metadata.dokStatus ? [metadata.dokStatus] : []),
            ...metadata.nationalInitiatives,
            ...(metadata.isHighValueDataset ? ["High Value Dataset"] : []),
          ]}
        />
      </div>
      <ProductActions
        uuid={uuid}
        metadata={metadata}
        linkedDistributions={linkedDistributions}
      />
      <Suspense fallback={<ProductTabsSkeleton />}>
        <ProductTabsSection
          uuid={uuid}
          metadata={metadata}
          linkedDistributions={linkedDistributions}
        />
      </Suspense>
      <ContactInfoCard
        contactMetadata={metadata.contactMetadata}
        contactOwner={metadata.contactOwner}
        contactPublisher={metadata.contactPublisher}
      />
    </div>
  );
}
