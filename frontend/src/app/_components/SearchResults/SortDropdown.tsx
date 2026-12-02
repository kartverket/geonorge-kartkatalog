"use client";

import { Select } from "@kv-designsystem/react";
import { useDictionary } from "@/components/I18nProvider";
import styles from "./SortDropdown.module.css";
import { useUpdateSearchParams } from "./useUpdateSearchParams";

export function SortDropdown({ value }: { value: string }) {
  const t = useDictionary().sort;
  const updateSearchParams = useUpdateSearchParams();

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    updateSearchParams((params) => params.set("orderby", event.target.value));
  };

  return (
    <Select
      value={value}
      onChange={handleChange}
      aria-label={t.label}
      width="auto"
      className={styles.select}
    >
      {Object.entries(t.options).map(([key, label]) => (
        <Select.Option key={key} value={key}>
          {label}
        </Select.Option>
      ))}
    </Select>
  );
}
