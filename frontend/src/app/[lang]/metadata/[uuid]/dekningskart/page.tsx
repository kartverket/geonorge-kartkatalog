import Breadcrumbs from "@/app/_components/Breadcrumbs/Breadcrumbs";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { getCoverageData, getMetadata } from "@/app/api";
import { Dekningskart } from "./Dekningskart";
import styles from "./page.module.css";
import { shouldShowCoverageMap } from "./utils";

export const instant = false;
export default async function DekningskartPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const uuid = (await params).uuid;
  const metadata = await getMetadata(uuid, true, await getLocale());
  const { coverageMap: t, metadata: d } = await getDictionary();
  if (!shouldShowCoverageMap(metadata)) {
    return <p>{t.noCoverage}</p>;
  }
  const coverageCompletenessUrl =
    metadata.coverageData?.completenessCoverageData?.type === "GEOJSON" &&
    metadata.coverageData?.completenessCoverageData?.url;
  let completenessData = null;

  try {
    if (coverageCompletenessUrl) {
      completenessData = await getCoverageData(coverageCompletenessUrl);
    }
  } catch (error) {
    console.warn("Failed to fetch completeness data:", error);
  }

  return (
    <div className={styles.dekningskartPage}>
      <div className={styles.breadcrumbContainer}>
        <Breadcrumbs
          segments={[
            { label: "Geonorge", href: "https://www.geonorge.no/" },
            { label: d.title, href: "" },
            {
              label: metadata.title ?? "-",
              href: `metadata/${uuid}`,
            },
            { label: t.breadcrumbCurrent },
          ]}
        />
      </div>
      <Dekningskart
        uuid={uuid}
        metadata={metadata}
        completenessDataString={completenessData}
      />
    </div>
  );
}
