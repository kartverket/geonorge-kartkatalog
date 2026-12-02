"use client";

import { Button, Heading, Paragraph } from "@kv-designsystem/react";
import { ExclamationmarkTriangleFillIcon } from "@navikt/aksel-icons";
import Link from "next/link";
import { useEffect } from "react";
import styles from "@/app/[lang]/metadata/[uuid]/error.module.css";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { localizedPath } from "@/lib/i18n";
import { LOCATIONS, trackClick } from "@/posthog/posthog";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const locale = useLocale();
  const { common, productPage } = useDictionary();
  const t = productPage.error;
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className={styles.content}>
      <div className={styles.titleRow}>
        <ExclamationmarkTriangleFillIcon aria-hidden className={styles.icon} />
        <Heading data-size="lg">{t.heading}</Heading>
      </div>
      <Paragraph>{t.description}</Paragraph>
      <div className={styles.actions}>
        <Button
          variant="primary"
          onClick={() => {
            trackClick("reload-page", LOCATIONS.MetadataPageError);
            retry();
          }}
        >
          {t.reload}
        </Button>
        <Link href={localizedPath(locale, "/")}>{common.backToFrontPage}</Link>
      </div>
    </div>
  );
}
