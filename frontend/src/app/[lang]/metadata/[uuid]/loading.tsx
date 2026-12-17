"use client";

import { Skeleton } from "@kv-designsystem/react";
import styles from "@/app/[lang]/metadata/[uuid]/loading.module.css";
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
  return (
    <div aria-hidden className={styles.header}>
      {!isBeta && (
        <nav className={styles.breadcrumb}>
          <Skeleton className={styles.breadcrumbSkeleton} />
        </nav>
      )}
      <Skeleton className={styles.accessSkeleton} />
      <h1 className={styles.title}>
        <Skeleton className={styles.titleSkeleton} />
      </h1>
      <p className={styles.organization}>
        <Skeleton className={styles.organizationSkeleton} />
      </p>
    </div>
  );
}

function ProductThumbnailSkeleton() {
  return <Skeleton aria-hidden className={styles.imageWrapper} />;
}

function ProductMetaSkeleton() {
  return (
    <div aria-hidden className={styles.metaGrid}>
      {metaFieldSkeletons.map(({ id, labelClassName, valueClassName }) => (
        <div className={styles.metaField} key={id}>
          <Skeleton className={labelClassName} />
          <Skeleton className={valueClassName} />
        </div>
      ))}

      <div className={styles.metaField}>
        <Skeleton className={styles.metaLabelLong} />
        <div className={styles.tagRow}>
          <Skeleton className={styles.tagShort} />
          <Skeleton className={styles.tagMedium} />
          <Skeleton className={styles.tagLong} />
        </div>
      </div>

      <div className={styles.metaField}>
        <Skeleton className={styles.metaLabelShort} />
        <div className={styles.tagRow}>
          <Skeleton className={styles.tagMedium} />
          <Skeleton className={styles.tagShort} />
          <Skeleton className={styles.tagMedium} />
        </div>
      </div>

      <div className={styles.metaField}>
        <Skeleton className={styles.metaLabelMedium} />
        <div className={styles.tagRow}>
          <Skeleton className={styles.tagShort} />
          <Skeleton className={styles.tagShort} />
        </div>
      </div>
    </div>
  );
}
