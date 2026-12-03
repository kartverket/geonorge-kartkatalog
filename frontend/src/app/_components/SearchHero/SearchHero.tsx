"use client";

import { Heading, Search, Tag } from "@kv-designsystem/react";
import { LocationPinFillIcon } from "@navikt/aksel-icons";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useUpdateSearchParams } from "@/app/_components/SearchResults/useUpdateSearchParams";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { basePath } from "@/lib/basePath";
import { localizedPath } from "@/lib/i18n";
import { LOCATIONS, trackClick } from "@/posthog/posthog";
import styles from "./SearchHero.module.css";
import { useSearchAutocomplete } from "./useSearchAutocomplete";

export function SearchHero({ initialValue = "" }: { initialValue?: string }) {
  const {
    productTypes: productLabels,
    search: searchLabel,
    common,
  } = useDictionary();
  const locale = useLocale();
  const [searchText, setSearchText] = useState(initialValue);
  const [isFocused, setIsFocused] = useState(false);
  const { suggestions } = useSearchAutocomplete(searchText);
  const showSuggestions = isFocused && suggestions.length > 0;
  const searchParams = useSearchParams();
  const updateSearchParams = useUpdateSearchParams();
  const [previousInitialValue, setPreviousInitialValue] =
    useState(initialValue);

  if (previousInitialValue !== initialValue) {
    setPreviousInitialValue(initialValue);
    setSearchText(initialValue);
  }

  // Tom tekst fjerner søkeordet. Scroller til toppen så man ser de første treffene.
  function search(text: string) {
    const trimmed = text.trim();
    updateSearchParams(
      (params) =>
        trimmed ? params.set("text", trimmed) : params.delete("text"),
      { scroll: true },
    );
  }

  function clearSearch() {
    setSearchText("");
    if (searchParams.has("text")) search("");
  }

  return (
    <section className={styles.hero}>
      <div className={styles.background} aria-hidden="true">
        <div className={styles.backgroundInner}>
          <LocationPinFillIcon
            className={`${styles.pin} ${styles.leftPin}`}
            aria-hidden
          />
          <LocationPinFillIcon
            className={`${styles.pin} ${styles.rightPin}`}
            aria-hidden
          />
        </div>
      </div>
      <div className={styles.inner}>
        <Heading data-size="lg" level={1} className={styles.title}>
          {searchLabel.findData}
        </Heading>
        <form
          action={`${basePath}${localizedPath(locale, "/")}`}
          method="get"
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            setIsFocused(false);
            search(searchText);
          }}
          onFocusCapture={() => setIsFocused(true)}
          onInputCapture={() => setIsFocused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setIsFocused(false);
            }
          }}
        >
          <label htmlFor="hero-search" className={styles.label}>
            {searchLabel.label}
          </label>
          <div className={styles.searchRow}>
            <div className={styles.searchInputWrapper}>
              <Search className={styles.searchField}>
                <Search.Input
                  id="hero-search"
                  name="text"
                  placeholder={searchLabel.placeholder}
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  type="search"
                  autoComplete="off"
                />
                <Search.Clear
                  onClick={() => {
                    clearSearch();
                    trackClick("clear-search", LOCATIONS.SearchHero);
                  }}
                />
              </Search>
              {showSuggestions ? (
                <ul
                  className={styles.suggestions}
                  aria-label={searchLabel.suggestions}
                >
                  {suggestions.map((suggestion) => (
                    <li key={suggestion.uuid}>
                      <Link
                        href={localizedPath(
                          locale,
                          `/metadata/${suggestion.uuid}`,
                        )}
                      >
                        <span>{suggestion.title}</span>
                        <Tag className={styles.hierarchyTag}>
                          {suggestion.hierarchyLevel
                            ? productLabels[suggestion.hierarchyLevel]
                            : productLabels.default}
                        </Tag>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <Search.Button className={styles.searchButton} variant="primary">
              {common.search}
            </Search.Button>
          </div>
        </form>
      </div>
    </section>
  );
}
