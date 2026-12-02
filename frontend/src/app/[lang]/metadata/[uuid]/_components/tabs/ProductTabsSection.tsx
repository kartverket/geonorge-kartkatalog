import { Suspense } from "react";
import { getDictionary } from "@/app/[lang]/dictionaries";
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
import type {
  LinkedDistributions,
  ProductMetadata,
} from "@/lib/schemas/product";

export async function ProductTabsSection({
  uuid,
  metadata,
  linkedDistributions,
}: {
  uuid: string;
  metadata: ProductMetadata;
  linkedDistributions: Promise<LinkedDistributions>;
}) {
  const [
    { productTypesDefinite },
    [
      fairStatusResult,
      tegnereglerResult,
      produktarkResult,
      produktspesifikasjonResult,
    ],
  ] = await Promise.all([
    getDictionary(),
    Promise.allSettled([
      getFairStatus(uuid),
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

  const productTypeDefinite = metadata.hierarchyLevel
    ? productTypesDefinite[metadata.hierarchyLevel]
    : productTypesDefinite.default;
  const showDocumentation = hasDocumentation({
    tegneregler,
    produktark,
    produktspesifikasjon,
  });

  const tabs: TabDefinition[] = [
    {
      value: "distribution",
      label: `Distribusjoner for ${productTypeDefinite}`,
    },
    { value: "info", label: `Informasjon om ${productTypeDefinite}` },
    ...(showDocumentation
      ? [{ value: "documentation", label: "Dokumentasjon" }]
      : []),
    ...(fairStatus
      ? [{ value: "quality", label: "Metadatakvalitet (FAIR)" }]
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
    </ProductTabs>
  );
}
