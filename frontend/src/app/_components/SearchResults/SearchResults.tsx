"use client";

import {
  Button,
  Heading,
  Pagination,
  usePagination,
} from "@kv-designsystem/react";
import { FunnelIcon } from "@navikt/aksel-icons";
import { type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { useDictionary } from "@/components/I18nProvider";
import { format } from "@/lib/i18n/dictionary";
import type { SearchResult } from "@/lib/schemas/search";
import type { DatasetCardData } from "@/lib/types/dataset";
import { DatasetCard } from "../DatasetCard/DatasetCard";
import { FacetSidebar } from "../FacetSidebar/FacetSidebar";
import { ActiveFilters } from "./ActiveFilters";
import styles from "./SearchResults.module.css";
import { Sidebar } from "./Sidebar";
import { SortDropdown } from "./SortDropdown";
import { ToTopButton } from "./ToTopButton";
import { useHideOnScrollDown } from "./useHideOnScrollDown";
import { usePersistedViewMode } from "./usePersistedViewMode";
import { useUpdateSearchParams } from "./useUpdateSearchParams";
import { ViewToggle } from "./ViewToggle";
import type { ViewMode } from "./viewMode";

type SearchResultsProps = {
  hero: ReactNode;
  initialViewMode?: ViewMode;
  initialResults: DatasetCardData[];
  pageSize: number;
  currentPage: number;
  totalCount: number;
  searchText: string;
  orderby: string;
  facets: SearchResult["facets"];
};

export function SearchResults({
  hero,
  initialViewMode = "grid",
  initialResults,
  currentPage,
  pageSize,
  totalCount,
  orderby,
  facets,
}: SearchResultsProps) {
  const t = useDictionary().searchResults;
  const [viewMode, setViewMode] = usePersistedViewMode(initialViewMode);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const topRef = useRef<HTMLElement>(null);
  const scopeRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const hidden = useHideOnScrollDown(isMobileFilterOpen, scopeRef);

  useEffect(() => {
    const scope = scopeRef.current;
    const heroEl = heroRef.current;
    if (!scope || !heroEl) return;
    const observer = new ResizeObserver(() => {
      scope.style.setProperty(
        "--search-hero-height",
        `${heroEl.offsetHeight}px`,
      );
    });
    observer.observe(heroEl);
    return () => observer.disconnect();
  }, []);

  const updateSearchParams = useUpdateSearchParams();

  const handlePageChange = (page: number) => {
    if (page === currentPage) return;
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    updateSearchParams((params) => params.set("page", page.toString()), {
      resetPage: false,
    });
  };

  const { pages, prevButtonProps, nextButtonProps } = usePagination({
    currentPage,
    setCurrentPage: handlePageChange,
    totalPages: Math.ceil(totalCount / pageSize),
    showPages: 7,
  });

  const resultsClassName = `${styles.results} ${
    viewMode === "list" ? styles.list : styles.grid
  }`;

  return (
    <div className={styles.stickyScope} data-hidden={hidden} ref={scopeRef}>
      <div className={styles.heroSticky} ref={heroRef} inert={hidden}>
        {hero}
      </div>
      <main className={styles.page} ref={topRef}>
        <div className={styles.pageInner}>
          <div className={styles.layout}>
            <Sidebar facets={facets} />
            <div
              className={`${styles.content} ${isMobileFilterOpen ? styles.mobileFilterOpen : ""}`}
            >
              <div className={styles.controls} inert={hidden}>
                <div className={styles.activeFilters}>
                  <Suspense fallback={null}>
                    <ActiveFilters facets={facets} />
                  </Suspense>
                </div>
                <div className={styles.header}>
                  <Heading level={2} data-size="sm">
                    {initialResults.length === 1
                      ? format(t.showingCountSingular, {
                          shown: initialResults.length,
                          total: totalCount,
                        })
                      : format(t.showingCountPlural, {
                          shown: initialResults.length,
                          total: totalCount,
                        })}
                  </Heading>
                  <div className={styles.headerControls}>
                    <ViewToggle value={viewMode} onChange={setViewMode} />
                    <div className={styles.sortDropdown}>
                      <Suspense fallback={null}>
                        <SortDropdown value={orderby} />
                      </Suspense>
                    </div>
                    <Button
                      variant="secondary"
                      data-icon
                      aria-pressed={isMobileFilterOpen}
                      aria-label={
                        isMobileFilterOpen ? t.hideFilter : t.showFilter
                      }
                      className={styles.mobileFilterToggle}
                      onClick={() => setIsMobileFilterOpen((open) => !open)}
                    >
                      <FunnelIcon aria-hidden />
                    </Button>
                  </div>
                </div>
              </div>
              <div className={styles.mobileFilterPanel}>
                <Suspense fallback={null}>
                  <FacetSidebar facets={facets} variant="mobile" />
                </Suspense>
                <Button
                  variant="primary"
                  className={styles.showResultsButton}
                  onClick={() => setIsMobileFilterOpen(false)}
                >
                  {totalCount === 1
                    ? format(t.showResultsSingular, { total: totalCount })
                    : format(t.showResultsPlural, { total: totalCount })}
                </Button>
              </div>
              <div className={resultsClassName}>
                {initialResults.map((r) => (
                  <DatasetCard key={r.uuid} viewMode={viewMode} {...r} />
                ))}
              </div>

              <div className={styles.loadMoreSection}>
                <Pagination>
                  <Pagination.List>
                    <Pagination.Item>
                      <Pagination.Button {...prevButtonProps} />
                    </Pagination.Item>

                    {pages.map(({ page, itemKey, buttonProps }) => (
                      <Pagination.Item key={itemKey}>
                        {typeof page === "number" && (
                          <Pagination.Button
                            asChild
                            aria-label={format(t.page, { page })}
                            {...buttonProps}
                          >
                            <p>{page}</p>
                          </Pagination.Button>
                        )}
                      </Pagination.Item>
                    ))}

                    <Pagination.Item>
                      <Pagination.Button {...nextButtonProps} />
                    </Pagination.Item>
                  </Pagination.List>
                </Pagination>

                <div className={styles.toTopButton}>
                  <ToTopButton />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
