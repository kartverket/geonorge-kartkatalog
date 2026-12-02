"use client";

import { Skeleton } from "@kv-designsystem/react";
import { useDictionary } from "@/components/I18nProvider";
import productActionsStyles from "./ProductActions.module.css";
import styles from "./Skeletons.module.css";

export function ProductActionSkeleton() {
  return <Skeleton aria-hidden className={productActionsStyles.actionButton} />;
}

export function DistributionTabSkeleton() {
  const t = useDictionary().productPage.loading;
  return (
    <div aria-hidden className={styles.stack}>
      <Skeleton className={styles.heading}>{t.access}</Skeleton>
      <Skeleton className={styles.row} />
      <Skeleton className={styles.row} />
      <Skeleton className={styles.heading}>{t.linked}</Skeleton>
      <Skeleton className={styles.row} />
      <Skeleton className={styles.row} />
      <Skeleton className={styles.row} />
    </div>
  );
}

export function ProductTabsSkeleton() {
  const t = useDictionary().productPage.loading;
  return (
    <div aria-hidden className={styles.stack}>
      <div className={styles.tabRow}>
        <Skeleton className={styles.tab}>{t.tab}</Skeleton>
        <Skeleton className={styles.tab}>{t.tab}</Skeleton>
        <Skeleton className={styles.tab}>{t.tab}</Skeleton>
      </div>
      <DistributionTabSkeleton />
    </div>
  );
}
