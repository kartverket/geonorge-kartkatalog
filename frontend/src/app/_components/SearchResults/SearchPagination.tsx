"use client";

import { Pagination, usePagination } from "@kv-designsystem/react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode, RefObject } from "react";
import { useDictionary } from "@/components/I18nProvider";
import { format } from "@/lib/i18n/dictionary";
import styles from "./SearchPagination.module.css";

type SearchPaginationProps = {
  currentPage: number;
  totalPages: number;
  scrollTargetRef: RefObject<HTMLElement | null>;
};

/** Sidebytte som ekte lenker, så søkeord, filtre og sortering følger med i adressen. */
export function SearchPagination({
  currentPage,
  totalPages,
  scrollTargetRef,
}: SearchPaginationProps) {
  const t = useDictionary().searchResults;
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Brukes bare til å regne ut hvilke sider som vises; navigasjonen gjøres av lenkene.
  const { pages, hasPrev, hasNext } = usePagination({
    currentPage,
    totalPages,
    showPages: 7,
  });

  const hrefFor = (page: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (page === 1) params.delete("page");
    else params.set("page", page.toString());
    const query = params.toString();
    return (query ? `${pathname}?${query}` : pathname) as Route;
  };

  const scrollToTop = () =>
    scrollTargetRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });

  const pageLink = (page: number, children?: ReactNode) => (
    <Link
      href={hrefFor(page)}
      scroll={false}
      onClick={scrollToTop}
      className={styles.pageLink}
    >
      {children}
    </Link>
  );

  return (
    <Pagination>
      <Pagination.List>
        <Pagination.Item>
          {hasPrev ? (
            <Pagination.Button asChild aria-label={t.previousPage}>
              {pageLink(currentPage - 1)}
            </Pagination.Button>
          ) : (
            <Pagination.Button aria-hidden />
          )}
        </Pagination.Item>

        {pages.map(({ page, itemKey }) => (
          <Pagination.Item key={itemKey}>
            {/* Link kun hvis page er et tall, ikke for "..." */}
            {typeof page === "number" && (
              <Pagination.Button
                asChild
                aria-label={format(t.page, { page })}
                aria-current={page === currentPage ? "true" : undefined}
              >
                {pageLink(page, page)}
              </Pagination.Button>
            )}
          </Pagination.Item>
        ))}

        <Pagination.Item>
          {hasNext ? (
            <Pagination.Button asChild aria-label={t.nextPage}>
              {pageLink(currentPage + 1)}
            </Pagination.Button>
          ) : (
            <Pagination.Button aria-hidden />
          )}
        </Pagination.Item>
      </Pagination.List>
    </Pagination>
  );
}
