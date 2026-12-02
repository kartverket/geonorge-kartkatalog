"use client";

import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";

type Options = {
  // Gå til side 1. Gjelder alle endringer unntatt bytte av side.
  resetPage?: boolean;
  scroll?: boolean;
};

/** Endrer søkeparametre i adressen og beholder resten (søkeord, filtre og sortering). */
export function useUpdateSearchParams() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    change: (params: URLSearchParams) => void,
    { resetPage = true, scroll = false }: Options = {},
  ) => {
    // Leser adressen ved klikk. usePagination i designsystemet husker gamle
    // klikkhåndterere, og da ville sortering og filtre blitt borte ved sidebytte.
    const params = new URLSearchParams(window.location.search);
    change(params);
    if (resetPage) params.delete("page");
    const query = params.toString();
    router.push((query ? `${pathname}?${query}` : pathname) as Route, {
      scroll,
    });
  };
}
