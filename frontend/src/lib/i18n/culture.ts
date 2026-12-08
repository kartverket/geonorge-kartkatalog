import type { Locale } from "./index";

const DEFAULT_LOCALE: Locale = "no";

// Delt med gamle Geonorge-sider (Register, Nedlasting, ...) via domenet .geonorge.no.
export const CULTURE_COOKIE = "_culture";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;
const SHARED_DOMAIN = ".geonorge.no";

/** Tolker no/nb/nn/en/en-GB som i backendens Language.fromTag. Ukjent gir null. */
export function localeFromTag(tag: string | null | undefined): Locale | null {
  const primary = tag?.trim().split(/[-_]/)[0]?.toLowerCase();
  if (primary === "en") return "en";
  if (primary === "no" || primary === "nb" || primary === "nn") return "no";
  return null;
}

/** Støttet språk med høyest q-verdi; lik q beholder rekkefølgen, q=0 og ugyldig q hoppes over. */
export function localeFromAcceptLanguage(
  header: string | null | undefined,
): Locale | null {
  const candidates = (header ?? "").split(",").flatMap((part) => {
    const locale = localeFromTag(part.split(";")[0]);
    const q = Number(/;\s*q=([^;]*)/i.exec(part)?.[1] ?? 1);
    return locale && q > 0 ? [{ locale, q }] : [];
  });
  return candidates.sort((a, b) => b.q - a.q)[0]?.locale ?? null;
}

/** Cookie > Accept-Language > norsk (samme prioritet som legacy CultureMiddleware). */
export function resolveLocale(
  cookie: string | null | undefined,
  acceptLanguage: string | null | undefined,
): Locale {
  return (
    localeFromTag(cookie) ??
    localeFromAcceptLanguage(acceptLanguage) ??
    DEFAULT_LOCALE
  );
}

/** Domene kun på geonorge.no-verter, slik at localhost og testmiljøer får host-cookie. */
export function cultureCookieDomain(hostname: string): string | undefined {
  return hostname === SHARED_DOMAIN.slice(1) || hostname.endsWith(SHARED_DOMAIN)
    ? SHARED_DOMAIN
    : undefined;
}

export function cultureCookieString(locale: Locale, hostname: string): string {
  const domain = cultureCookieDomain(hostname);
  return [
    `${CULTURE_COOKIE}=${locale}`,
    "Path=/",
    `Max-Age=${ONE_YEAR_SECONDS}`,
    "SameSite=Lax",
    ...(domain ? [`Domain=${domain}`, "Secure"] : []),
  ].join("; ");
}

/** Skriver språkvalget slik at andre Geonorge-sider følger med. */
export function persistCulture(locale: Locale): void {
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API mangler bred støtte
  document.cookie = cultureCookieString(locale, window.location.hostname);
}
