"use client";

import { Search } from "@kv-designsystem/react";
import { useState } from "react";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { format } from "@/lib/i18n/dictionary";
import {
  FacetGroup,
  type FacetGroupProps,
  type FacetValue,
} from "./FacetGroup";

function matchesSearch(
  value: FacetValue,
  searchTerm: string,
  locale: string,
): boolean {
  return (value.label ?? value.name)
    .toLocaleLowerCase(locale)
    .includes(searchTerm);
}

export function SearchableFacetGroup({
  label,
  values,
  initialVisibleCount,
  ...props
}: FacetGroupProps) {
  const locale = useLocale() === "no" ? "nb-NO" : "en";
  const { facets: t, common } = useDictionary();
  const [search, setSearch] = useState("");
  const searchTerm = search.trim().toLocaleLowerCase(locale);
  const isSearching = searchTerm.length > 0;
  const filteredValues = isSearching
    ? values.filter((value) => matchesSearch(value, searchTerm, locale))
    : values;

  return (
    <FacetGroup
      {...props}
      label={label}
      values={filteredValues}
      initialVisibleCount={isSearching ? undefined : initialVisibleCount}
      filterControl={
        <Search>
          <Search.Input
            aria-label={format(t.searchIn, {
              label: label.toLocaleLowerCase(locale),
            })}
            placeholder={common.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Search>
      }
    />
  );
}
