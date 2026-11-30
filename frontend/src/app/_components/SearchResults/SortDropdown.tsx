"use client";

import { Select } from "@kv-designsystem/react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDictionary } from "@/components/I18nProvider";
import styles from "./SortDropdown.module.css";

export function SortDropdown({ value }: { value: string }) {
  const t = useDictionary().sort;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("orderby", event.target.value);
    router.push(`${pathname}?${params.toString()}` as Route, { scroll: false });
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
