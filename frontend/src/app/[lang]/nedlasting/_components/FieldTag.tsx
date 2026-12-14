import { Tag } from "@kv-designsystem/react";
import type { ReactNode } from "react";
import styles from "./FieldTag.module.css";

type FieldTagProps = {
  color: "warning" | "info";
  hidden?: boolean;
  children: ReactNode;
};

/** Felles base for tagger ved label på skjemafelt. Skjult tag tar fortsatt plass. */
export function FieldTag({ color, hidden = false, children }: FieldTagProps) {
  return (
    <Tag
      data-color={color}
      className={`${styles.fieldTag} ${hidden ? styles.hidden : ""}`}
    >
      {children}
    </Tag>
  );
}
