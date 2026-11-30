import type { Route } from "next";

export const LOCALES = ["no", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "no";
export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" && LOCALES.some((locale) => locale === value)
  );
}

function toLocale(languageTag: string): Locale | undefined {
  const primary = languageTag.trim().toLowerCase().split("-")[0];
  if (primary === "no" || primary === "nb" || primary === "nn") return "no";
  if (primary === "en") return "en";
  return undefined;
}

export function matchAcceptLanguage(header: string | null): Locale {
  if (!header) return DEFAULT_LOCALE;

  const candidates = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.split(";");
      const quality = params
        .map((param) => param.trim())
        .find((param) => param.startsWith("q="));
      const q = quality ? Number(quality.slice(2)) : 1;
      return { tag, q: Number.isFinite(q) && q <= 1 ? q : 0, index };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { tag } of candidates) {
    const locale = toLocale(tag);
    if (locale) return locale;
  }
  return DEFAULT_LOCALE;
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
