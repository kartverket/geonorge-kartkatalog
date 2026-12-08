import { Suspense } from "react";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { DistributionTabSkeleton } from "@/app/[lang]/metadata/[uuid]/_components/Skeletons";
import { TabPanel } from "@/app/[lang]/metadata/[uuid]/_components/shared/TabPanel";
import { DistributionTab } from "@/app/[lang]/metadata/[uuid]/_components/tabs/DistributionTab";
import { FairTab } from "@/app/[lang]/metadata/[uuid]/_components/tabs/FairTab";
import { InfoTab } from "@/app/[lang]/metadata/[uuid]/_components/tabs/InfoTab";
import { ProductDocumentationTab } from "@/app/[lang]/metadata/[uuid]/_components/tabs/ProductDocumentationTab";
import {
  ProductTabs,
  type TabDefinition,
} from "@/app/[lang]/metadata/[uuid]/_components/tabs/ProductTabs";
import { hasDocumentation } from "@/app/[lang]/metadata/[uuid]/_utils/productPage";
import { unwrapSettled } from "@/app/[lang]/metadata/[uuid]/_utils/utils";
import {
  getFairStatus,
  getProduktark,
  getProduktspesifikasjon,
  getTegneregler,
} from "@/app/api";
import { format } from "@/lib/i18n/dictionary";
import type {
  LinkedDistributions,
  ProductMetadata,
} from "@/lib/schemas/product";
import { ConformanceTab } from "./ConformanceTab";

export async function ProductTabsSection({
  uuid,
  metadata,
  linkedDistributions,
}: {
  uuid: string;
  metadata: ProductMetadata;
  linkedDistributions: Promise<LinkedDistributions>;
}) {
  const locale = await getLocale();
  const [
    { productTypesDefinite, productPage },
    [
      fairStatusResult,
      tegnereglerResult,
      produktarkResult,
      produktspesifikasjonResult,
    ],
  ] = await Promise.all([
    getDictionary(),
    Promise.allSettled([
      getFairStatus(uuid, locale),
      getTegneregler(uuid),
      getProduktark(uuid),
      getProduktspesifikasjon(uuid),
    ]),
  ]);

  const fairStatus = unwrapSettled(
    fairStatusResult,
    "Kunne ikke laste FAIR-status",
    null,
  );

  const tegneregler = unwrapSettled(
    tegnereglerResult,
    "Kunne ikke laste tegneregler",
    null,
  );

  const produktark = unwrapSettled(
    produktarkResult,
    "Kunne ikke laste produktark",
    null,
  );

  const produktspesifikasjon = unwrapSettled(
    produktspesifikasjonResult,
    "Kunne ikke laste produktspesifikasjon",
    null,
  );
  const conformance = {
    qualitySpecifications: metadata.qualitySpecifications,
    dataQualityMeasures: metadata.dataQualityMeasures,
  };

  const productTypeDefinite = metadata.hierarchyLevel
    ? productTypesDefinite[metadata.hierarchyLevel]
    : productTypesDefinite.default;
  const showDocumentation = hasDocumentation({
    tegneregler,
    produktark,
    produktspesifikasjon,
  });

  const t = productPage.tabs;
  const tabs: TabDefinition[] = [
    {
      value: "distribution",
      label: format(t.distribution, { type: productTypeDefinite }),
    },
    { value: "info", label: format(t.info, { type: productTypeDefinite }) },
    ...(showDocumentation
      ? [{ value: "documentation", label: t.documentation }]
      : []),
    ...(fairStatus ? [{ value: "quality", label: t.quality }] : []),
    ...(conformance.dataQualityMeasures.length > 0 ||
    conformance.qualitySpecifications.length > 0
      ? [{ value: "conformance", label: t.conformance }]
      : []),
  ];

  return (
    <ProductTabs tabs={tabs}>
      <Suspense
        fallback={
          <TabPanel value="distribution">
            <DistributionTabSkeleton />
          </TabPanel>
        }
      >
        <DistributionTab
          uuid={uuid}
          metadata={metadata}
          linkedDistributions={linkedDistributions}
        />
      </Suspense>
      <InfoTab metadata={metadata} />
      {showDocumentation && (
        <ProductDocumentationTab
          tegneregler={tegneregler}
          produktark={produktark}
          produktspesifikasjon={produktspesifikasjon}
        />
      )}
      {fairStatus && <FairTab fairStatus={fairStatus} />}
      {conformance.dataQualityMeasures.length > 0 ||
      conformance.qualitySpecifications.length > 0 ? (
        <TabPanel value="conformance">
          <ConformanceTab conformance={conformance} />
        </TabPanel>
      ) : null}
    </ProductTabs>
  );
}
