"use client";

import { useSearchParams } from "next/navigation";
import { useUpdateSearchParams } from "@/app/_components/SearchResults/useUpdateSearchParams";
import { FACET_CONFIG, withHits } from "@/lib/facets";
import type { SearchResult } from "@/lib/schemas/search";
import { FacetGroup } from "./FacetGroup";
import styles from "./FacetSidebar.module.css";
import { SearchableFacetGroup } from "./SearchableFacetGroup";

type SearchFacet = SearchResult["facets"][number];

export function FacetSidebar({
  facets,
  variant = "desktop",
}: {
  facets: SearchFacet[];
  variant?: "desktop" | "mobile";
}) {
  const searchParams = useSearchParams();
  const updateSearchParams = useUpdateSearchParams();

  const toggleFilter = (field: string, value: string) => {
    updateSearchParams((params) => {
      if (params.has(field, value)) {
        params.delete(field, value);
      } else {
        params.append(field, value);
      }
    });
  };

  const groups = withHits(facets)
    .filter((facet) => facet.label != null)
    .map((facet, index) => {
      const config = FACET_CONFIG[facet.facetField];
      const Group = config?.searchable ? SearchableFacetGroup : FacetGroup;

      return (
        <div key={facet.facetField} className={styles.groupWrapper}>
          {index > 0 && <div className={styles.divider} />}
          <Group
            field={facet.facetField}
            label={facet.label as string}
            values={facet.values}
            selected={searchParams.getAll(facet.facetField)}
            initialVisibleCount={config?.initialVisibleCount}
            onToggle={toggleFilter}
          />
        </div>
      );
    });

  if (variant === "mobile") {
    return <div className={styles.mobilePanel}>{groups}</div>;
  }

  return <aside className={styles.sidebar}>{groups} </aside>;
}
