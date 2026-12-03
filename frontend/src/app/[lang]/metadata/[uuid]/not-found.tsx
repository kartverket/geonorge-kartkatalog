"use client";

import { Heading } from "@kv-designsystem/react";
import Link from "next/link";
import styles from "@/app/[lang]/metadata/[uuid]/not-found.module.css";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { localizedPath } from "@/lib/i18n";

export default function NotFound() {
  const locale = useLocale();
  const { common, productPage: t } = useDictionary();
  return (
    <div className={styles.content}>
      <Heading>{t.notFound.heading}</Heading>
      <p>{t.notFound.description}</p>
      <Link href={localizedPath(locale, "/")}>{common.backToFrontPage}</Link>
    </div>
  );
}
