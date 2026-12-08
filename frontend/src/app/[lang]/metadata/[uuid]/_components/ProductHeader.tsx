import Breadcrumbs from "@/app/_components/Breadcrumbs/Breadcrumbs";
import { getDictionary } from "@/app/[lang]/dictionaries";
import { AccessStateTag } from "@/components/AccessStateTag/AccessStateTag";
import type { AccessState } from "@/lib/schemas/common";
import styles from "./ProductHeader.module.css";

export async function ProductHeader({
  title,
  organizations,
  access,
}: {
  title: string | null;
  organizations: string[];
  access: AccessState | null;
}) {
  const { metadata } = await getDictionary();
  return (
    <div className={styles.header}>
      <Breadcrumbs
        segments={[
          { label: "Geonorge", href: "https://www.geonorge.no/" },
          { label: metadata.title, href: "/" },
          { label: title ?? "-" },
        ]}
      />
      <div className={styles.badgeRow}>
        <AccessStateTag accessState={access} context="access" />
        {organizations.map((organization) => (
          <span
            key={organization}
            className={`ds-tag ${styles.orgTag}`}
            data-color="neutral"
            data-size="sm"
          >
            {organization}
          </span>
        ))}
      </div>
      <h1 className={styles.title}>{title ?? "-"}</h1>
    </div>
  );
}
