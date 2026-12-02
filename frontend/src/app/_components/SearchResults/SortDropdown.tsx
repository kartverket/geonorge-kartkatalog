"use client";

import { Select } from "@kv-designsystem/react";
import { useUpdateSearchParams } from "./useUpdateSearchParams";
import styles from "./SortDropdown.module.css";

const SORT_OPTIONS = [
  { value: "score", label: "Mest relevant" },
  { value: "newest", label: "Nyeste" },
  { value: "updated", label: "Sist oppdatert" },
  { value: "title", label: "Tittel A-Å" },
  { value: "title_desc", label: "Tittel Å-A" },
  { value: "organization", label: "Organisasjon A-Å" },
  { value: "organization_desc", label: "Organisasjon Å-A" },
];

export function SortDropdown({ value }: { value: string }) {
  const updateSearchParams = useUpdateSearchParams();

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    updateSearchParams((params) => params.set("orderby", event.target.value));
  };

  return (
    <Select
      value={value}
      onChange={handleChange}
      aria-label="Sorter søkeresultater"
      width="auto"
      className={styles.select}
    >
      {SORT_OPTIONS.map((option) => (
        <Select.Option key={option.value} value={option.value}>
          {option.label}
        </Select.Option>
      ))}
    </Select>
  );
}
