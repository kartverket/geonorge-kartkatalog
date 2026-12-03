"use client";

import { Tag } from "@kv-designsystem/react";
import { useDictionary } from "@/components/I18nProvider";
import styles from "./RequiredTag.module.css";

/** Tag ved label for påkrevde felt. Skjules når feltet er fylt ut, men tar fortsatt plass. */
export function RequiredTag({ hidden }: { hidden: boolean }) {
  const t = useDictionary().downloadPage;
  return (
    <Tag
      data-color="warning"
      className={`${styles.requiredTag} ${hidden ? styles.hidden : ""}`}
    >
      {t.required}
    </Tag>
  );
}
