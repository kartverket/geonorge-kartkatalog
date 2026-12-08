import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { localizedPath } from "@/lib/i18n";
import { DownloadPageContent } from "./_components/DownloadPageContent";
import styles from "./page.module.css";

export default async function NedlastingPage() {
  const locale = await getLocale();
  const { breadcrumbs, metadata, downloadPage } = await getDictionary();
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <nav aria-label={breadcrumbs.label} className={styles.breadcrumb}>
          <a href="/">Geonorge</a> {"›"}{" "}
          <Link href={localizedPath(locale, "/")}>{metadata.title}</Link> {"›"}{" "}
          <span>{downloadPage.breadcrumb}</span>
        </nav>
        <Suspense fallback={null}>
          <DownloadPageContent />
        </Suspense>
      </div>
    </main>
  );
}
