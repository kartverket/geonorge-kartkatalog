import Link from "next/link";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { localizedPath } from "@/lib/i18n";
import styles from "./Breadcrumbs.module.css";

export type BreadcrumbSegment = {
  label: string;
  href?: string;
};

export interface BreadcrumbsProps {
  segments: BreadcrumbSegment[];
}

export default async function Breadcrumbs({ segments }: BreadcrumbsProps) {
  const [locale, dictionary] = await Promise.all([
    getLocale(),
    getDictionary(),
  ]);
  return (
    <nav
      aria-label={dictionary.breadcrumbs.label}
      className={styles.breadcrumb}
    >
      {segments.map((segment, index) => {
        const path = segment.href?.startsWith("/")
          ? segment.href
          : `/${segment.href}`;

        const key = `breadcrumb-${index}`;
        return (
          <span key={key}>
            {segment.href != null ? (
              <Link
                href={localizedPath(locale, path)}
                className={index === segments.length - 1 ? styles.current : ""}
              >
                {segment.label}
              </Link>
            ) : (
              <span className={styles.current}>{segment.label}</span>
            )}
            {index < segments.length - 1 && " › "}
          </span>
        );
      })}
    </nav>
  );
}
