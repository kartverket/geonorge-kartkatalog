"use client";

import { Skeleton } from "@kv-designsystem/react";
import styles from "@/app/[lang]/metadata/[uuid]/loading.module.css";
import { useDictionary } from "@/components/I18nProvider";
import { isBeta } from "@/lib/basePath";

const metaFieldSkeletons = [
  {
    id: "spatial-scope",
    labelClassName: styles.metaLabelMedium,
    valueClassName: styles.metaValueShort,
  },
  {
    id: "maintenance-frequency",
    labelClassName: styles.metaLabelLong,
    valueClassName: styles.metaValueMedium,
  },
  {
    id: "updated-date",
    labelClassName: styles.metaLabelMedium,
    valueClassName: styles.metaValueShort,
  },
  {
    id: "representation",
    labelClassName: styles.metaLabelLong,
    valueClassName: styles.metaValueTag,
  },
  {
    id: "resolution-scale",
    labelClassName: styles.metaLabelShort,
    valueClassName: styles.metaValueShort,
  },
  {
    id: "fair-status",
    labelClassName: styles.metaLabelLong,
    valueClassName: styles.metaValueShort,
  },
];

export default function Loading() {
  return (
    <div className={styles.content}>
      <ProductHeaderSkeleton />
      <div className={styles.metaRow}>
        <ProductThumbnailSkeleton />
        <ProductMetaSkeleton />
      </div>
    </div>
  );
}

function ProductHeaderSkeleton() {
  const t = useDictionary().productPage.loading;
  return (
    <div aria-hidden className={styles.header}>
      {!isBeta && (
        <nav aria-label={t.breadcrumbs} className={styles.breadcrumb}>
          <Skeleton className={styles.breadcrumbSkeleton}>
            {t.breadcrumbs}
          </Skeleton>
        </nav>
      )}
      <Skeleton className={styles.accessSkeleton} />
      <h1 className={styles.title}>
        <Skeleton className={styles.titleSkeleton}>{t.title}</Skeleton>
      </h1>
      <p className={styles.organization}>
        <Skeleton className={styles.organizationSkeleton}>
          {t.organization}
        </Skeleton>
      </p>
    </div>
  );
}

function ProductThumbnailSkeleton() {
  return <Skeleton aria-hidden className={styles.imageWrapper} />;
}

function ProductMetaSkeleton() {
  const t = useDictionary().productPage.loading;
  return (
    <div aria-hidden className={styles.metaGrid}>
      {metaFieldSkeletons.map(({ id, labelClassName, valueClassName }) => (
        <div className={styles.metaField} key={id}>
          <Skeleton className={labelClassName}>{t.label}</Skeleton>
          <Skeleton className={valueClassName}>{t.value}</Skeleton>
        </div>
      ))}

      <div className={styles.metaField}>
        <Skeleton className={styles.metaLabelLong}>{t.categories}</Skeleton>
        <div className={styles.tagRow}>
          <Skeleton className={styles.tagShort}>{t.category}</Skeleton>
          <Skeleton className={styles.tagMedium}>{t.category}</Skeleton>
          <Skeleton className={styles.tagLong}>{t.category}</Skeleton>
        </div>
      </div>

      <div className={styles.metaField}>
        <Skeleton className={styles.metaLabelShort}>{t.themes}</Skeleton>
        <div className={styles.tagRow}>
          <Skeleton className={styles.tagMedium}>{t.themes}</Skeleton>
          <Skeleton className={styles.tagShort}>{t.themes}</Skeleton>
          <Skeleton className={styles.tagMedium}>{t.themes}</Skeleton>
        </div>
      </div>

      <div className={styles.metaField}>
        <Skeleton className={styles.metaLabelMedium}>{t.formats}</Skeleton>
        <div className={styles.tagRow}>
          <Skeleton className={styles.tagShort}>{t.format}</Skeleton>
          <Skeleton className={styles.tagShort}>{t.format}</Skeleton>
        </div>
      </div>
    </div>
  );
}
