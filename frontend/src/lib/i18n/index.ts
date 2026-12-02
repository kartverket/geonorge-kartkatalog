import type { Route } from "next";

export const LOCALES = ["no", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "no";

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" && LOCALES.some((locale) => locale === value)
  );
}

export function withLocale(pathname: string, locale: Locale): string {
  const segments = pathname.split("/");
  if (isLocale(segments[1])) {
    segments[1] = locale;
    return segments.join("/");
  }
  return `/${locale}${pathname === "/" ? "" : pathname}`;
}

export function localizedPath(locale: Locale, pathname: string): Route {
  return withLocale(pathname, locale) as Route;
}

export function otherLocale(locale: Locale): Locale {
  return locale === "no" ? "en" : "no";
}

export function switchLocalePath(
  pathname: string,
  target: Locale,
  search = "",
): Route {
  const query = search && !search.startsWith("?") ? `?${search}` : search;
  return `${withLocale(pathname, target)}${query}` as Route;
}

export function intlLocale(locale: Locale): "nb-NO" | "en-GB" {
  return locale === "en" ? "en-GB" : "nb-NO";
}
