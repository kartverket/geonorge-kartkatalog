import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { cache } from "react";
import { basePath } from "@/lib/basePath";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { type Alerts, parseAlert } from "@/lib/schemas/alerts";
import {
  type AuthInfo,
  parseAuthInfo,
  parseGeoIdToken,
} from "@/lib/schemas/auth";
import {
  type DownloadInsightGroups,
  parseRegisterCodeListValues,
  type RegisterCodeListValue,
} from "@/lib/schemas/download";
import {
  type LinkedDistributions,
  type ProductFairStatus,
  type ProductMetadata,
  parseLinkedDistributions,
  parseProductFairStatus,
  parseProductMetadata,
} from "@/lib/schemas/product";
import {
  type ProduktarkItem,
  parseProduktarkItem,
} from "@/lib/schemas/produktark";
import {
  type ProduktspesifikasjonItem,
  parseProduktspesifikasjonItem,
} from "@/lib/schemas/produktspesifikasjon";
import { parseSearchResult, type SearchResult } from "@/lib/schemas/search";
import {
  parseTegnereglerItem,
  type TegnereglerItem,
} from "@/lib/schemas/tegneregler";

const API_BASE = process.env.API_BASE;
const API_V1 = `${API_BASE}/api/v1`;
const REGISTER_BASE_URL = process.env.REGISTER_BASE_URL;
const katalogBaseUrl: string | undefined = process.env.KATALOG_BASE_URL;
export const KATALOG_ORIGIN = new URL(katalogBaseUrl ?? "https://dummy.org")
  .origin;

export function getKatalogUrl(path: string): URL {
  return new URL(path, KATALOG_ORIGIN);
}

export class HttpError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, statusText: string, body: unknown) {
    super(`HTTP ${status} ${statusText}`);
    this.status = status;
    this.body = body;
  }
}

function geoIdRequestHeaders(cookie?: string) {
  const publicUrl = new URL(KATALOG_ORIGIN);
  return {
    Origin: KATALOG_ORIGIN,
    "X-Forwarded-Host": publicUrl.host,
    "X-Forwarded-Proto": publicUrl.protocol.slice(0, -1),
    "X-Forwarded-Port":
      publicUrl.port || (publicUrl.protocol === "https:" ? "443" : "80"),
    ...(cookie ? { Cookie: cookie } : {}),
  };
}

export async function startGeoIdLogin(): Promise<Response> {
  return fetch(`${API_BASE}/auth/geoid/login`, {
    headers: geoIdRequestHeaders(),
    redirect: "manual",
    cache: "no-store",
  });
}

export async function startLogout(cookie?: string): Promise<Response> {
  return fetch(`${API_BASE}/auth/geoid/logout`, {
    method: "POST",
    headers: {
      Origin: KATALOG_ORIGIN,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    redirect: "manual",
    cache: "no-store",
  });
}

export async function geoIdCallback(
  search: string,
  cookie?: string,
): Promise<Response> {
  const callbackUrl = new URL(`${basePath}/bff/auth/geoid/callback`, API_BASE);
  callbackUrl.search = search;

  return fetch(callbackUrl, {
    method: "GET",
    headers: geoIdRequestHeaders(cookie),
    redirect: "manual",
    cache: "no-store",
  });
}

export async function getGeoIdAuthInfo(cookie?: string): Promise<AuthInfo> {
  const body = await fetchJson(`${API_BASE}/api/me/geoid`, {
    method: "GET",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Origin: KATALOG_ORIGIN,
      ...(cookie ? { Cookie: cookie } : {}),
    },
  });

  return parseAuthInfo(body);
}

/** Henter GeoID-tokenet til sesjonen fra backend. Tokenet skal aldri sendes til nettleseren. */
export async function getGeoIdAccessToken(cookie: string): Promise<string> {
  const body = await fetchJson(
    `${API_BASE}/api/internal/auth/geoid/token`,
    {
      method: "GET",
      cache: "no-store",
      headers: { Origin: KATALOG_ORIGIN, Cookie: cookie },
    },
    { notFoundOn404: false },
  );

  return parseGeoIdToken(body).accessToken;
}

async function fetchText(
  url: string,
  options: RequestInit = {},
): Promise<string> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const body = await res.text();

    if (!res.ok) {
      throw new HttpError(res.status, res.statusText, body);
    }
    return body;
  } catch (err: unknown) {
    const maybeErr = err as { name?: string } | undefined;
    if (maybeErr?.name === "AbortError") {
      throw new Error(`Request to ${url} timed out after 8000ms`);
    }
    throw err;
  } finally {
    clearTimeout(id);
  }
}

async function fetchJson(
  url: string,
  options: RequestInit = {},
  { timeout = 8000, notFoundOn404 = true } = {},
): Promise<unknown> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(options.headers as Record<string, string> | undefined),
      },
    });

    clearTimeout(id);

    const contentType = res.headers.get("content-type") || "";
    let body: unknown = null;
    if (contentType.includes("application/json")) {
      body = await res.json();
    } else {
      // Fallback to text for non-json responses (useful for error messages)
      body = await res.text();
    }

    if (res.status === 404) {
      if (notFoundOn404) {
        notFound();
      } else return null;
    }

    if (!res.ok) {
      throw new HttpError(res.status, res.statusText, body);
    }
    return body;
  } catch (err: unknown) {
    clearTimeout(id);
    // AbortError when fetch is aborted in Node/Browser has different shapes; check name via typed guard
    const maybeErr = err as { name?: string } | undefined;
    if (maybeErr?.name === "AbortError") {
      throw new Error(`Request to ${url} timed out after ${timeout}ms`);
    }
    throw err;
  }
}

// Sender alltid lang, så backenden aldri faller tilbake til _culture-cookie/Accept-Language.
function langQuery(lang: Locale): string {
  return `?lang=${lang}`;
}

/**
 * Fetch metadata for a dataset by UUID.
 * Intended for server-side usage (Next.js server components / getServerSideProps, etc.).
 */
export const getMetadata = cache(
  async (
    uuid: string,
    notFoundOn404 = true,
    lang: Locale = DEFAULT_LOCALE,
  ): Promise<ProductMetadata> => {
    if (!uuid) throw new Error("uuid is required");
    const url = `${API_V1}/metadata/${encodeURIComponent(uuid)}${langQuery(lang)}`;
    // Fetch as unknown and validate the shape with Zod before returning typed data
    const body = await fetchJson(url, { method: "GET" }, { notFoundOn404 });
    return parseProductMetadata(body);
  },
);

/** Som getMetadata, men gir null når posten ikke finnes (for route handlers). */
export async function findMetadata(
  uuid: string,
): Promise<ProductMetadata | null> {
  const url = `${API_BASE}/metadata/${encodeURIComponent(uuid)}`;
  const body = await fetchJson(
    url,
    { method: "GET" },
    { notFoundOn404: false },
  );
  return body === null ? null : parseProductMetadata(body);
}

/**
 * Fetch linked distributions (applications, view services,
 download services) for a dataset by UUID.
 * Intended for server-side usage (Next.js server components).
 */
export async function getLinkedDistributions(
  uuid: string,
  lang: Locale = DEFAULT_LOCALE,
): Promise<LinkedDistributions> {
  if (!uuid) throw new Error("uuid is required");
  const url = `${API_V1}/metadata/${encodeURIComponent(uuid)}/linked-distributions${langQuery(lang)}`;
  const body = await fetchJson(
    url,
    { method: "GET" },
    // Longer than the default, so the backend's MET requests (20 s) can finish.
    { timeout: 25000, notFoundOn404: false },
  );
  return parseLinkedDistributions(body);
}

// Register svarer på norsk uten lang, så lang sendes bare for andre språk.
function registerLangQuery(lang: Locale): string {
  return lang === DEFAULT_LOCALE ? "" : `?lang=${lang}`;
}

/**
 * Fetch FAIR status for a dataset by UUID.
 * Intended for server-side usage (Next.js server components / getServerSideProps, etc.).
 */
export async function getFairStatus(
  uuid: string,
  lang: Locale = DEFAULT_LOCALE,
): Promise<ProductFairStatus | null> {
  if (!uuid) throw new Error("uuid is required");
  const url = `${REGISTER_BASE_URL}/api/fair/${encodeURIComponent(uuid)}${registerLangQuery(lang)}`;
  const body = await fetchJson(
    url,
    { method: "GET" },
    {
      notFoundOn404: false,
    },
  );
  if (body === null) return null;
  return parseProductFairStatus(body);
}

/**
 * Fetch alerts for a product by UUID.
 * Intended for server-side usage (Next.js server components / getServerSideProps, etc.).
 */
export async function getProductAlerts(uuid: string): Promise<Alerts | null> {
  if (!uuid) throw new Error("uuid is required");
  const url = `${REGISTER_BASE_URL}/api/alerts/${encodeURIComponent(uuid)}`;
  const body = await fetchJson(
    url,
    { method: "GET" },
    {
      notFoundOn404: false,
    },
  );
  if (body === null) return null;

  return parseAlert(body);
}

/**
 * Fetch produktark (product sheet) for a product by UUID.
 * Intended for server-side usage (Next.js server components / getServerSideProps, etc.).
 */
export async function getProduktark(
  uuid: string,
): Promise<ProduktarkItem | null> {
  if (!uuid) throw new Error("uuid is required");
  const url = `${API_V1}/metadata/${encodeURIComponent(uuid)}/produktark`;
  const body = await fetchJson(
    url,
    { method: "GET" },
    {
      notFoundOn404: false,
    },
  );
  if (body === null) return null;

  return parseProduktarkItem(body);
}

/**
 * Fetch produktspesifikasjon (product specification) for a product by UUID.
 * Intended for server-side usage (Next.js server components / getServerSideProps, etc.).
 */
export async function getProduktspesifikasjon(
  uuid: string,
): Promise<ProduktspesifikasjonItem | null> {
  if (!uuid) throw new Error("uuid is required");
  const url = `${API_V1}/metadata/${encodeURIComponent(uuid)}/produktspesifikasjon`;
  const body = await fetchJson(
    url,
    { method: "GET" },
    {
      notFoundOn404: false,
    },
  );
  if (body === null) return null;

  return parseProduktspesifikasjonItem(body);
}

/**
 * Fetch tegneregler (cartography rules) for a product by UUID.
 * Intended for server-side usage (Next.js server components / getServerSideProps, etc.).
 */
export async function getTegneregler(
  uuid: string,
): Promise<TegnereglerItem | null> {
  if (!uuid) throw new Error("uuid is required");
  const url = `${API_V1}/metadata/${encodeURIComponent(uuid)}/tegneregler`;
  const body = await fetchJson(
    url,
    { method: "GET" },
    {
      notFoundOn404: false,
    },
  );
  if (body === null) return null;

  return parseTegnereglerItem(body);
}

export async function getSearchResults({
  text,
  limit = 25,
  offset = 1,
  orderby = "score",
  filters = {},
  lang = DEFAULT_LOCALE,
}: {
  text?: string;
  limit?: number;
  offset?: number;
  orderby?: string;
  filters?: Record<string, string[]>;
  lang?: Locale;
}): Promise<SearchResult> {
  const params = new URLSearchParams();
  params.set("lang", lang);
  if (text?.trim()) params.set("text", text.trim());
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  params.set("orderby", orderby);

  let i = 0;
  for (const [field, values] of Object.entries(filters)) {
    for (const value of values) {
      params.set(`facets[${i}]name`, field);
      params.set(`facets[${i}]value`, value);
      i++;
    }
  }

  const url = `${API_V1}/search?${params.toString()}`;
  const body = await fetchJson(url, { method: "GET" });
  return parseSearchResult(body);
}

async function getRegisterCodeListValues(
  name: string,
  lang: Locale,
): Promise<RegisterCodeListValue[]> {
  "use cache";
  cacheLife("days");

  const url = `${REGISTER_BASE_URL}/api/metadata-kodelister/${encodeURIComponent(name)}${registerLangQuery(lang)}`;
  const body = await fetchJson(
    url,
    { method: "GET", headers: { "Accept-Language": "no" } },
    { notFoundOn404: false },
  );
  return parseRegisterCodeListValues(body);
}

// Feil caches ikke, slik at en midlertidig feil i registeret ikke gir tomme lister i et døgn
async function getRegisterCodeListValuesOrEmpty(
  name: string,
  lang: Locale,
): Promise<RegisterCodeListValue[]> {
  try {
    return await getRegisterCodeListValues(name, lang);
  } catch (error) {
    console.warn(`Failed to fetch code list ${name}`, error);
    return [];
  }
}

export async function getDownloadInsightGroups(
  lang: Locale = DEFAULT_LOCALE,
): Promise<DownloadInsightGroups> {
  const [formal, brukergrupper] = await Promise.all([
    getRegisterCodeListValuesOrEmpty("formal", lang),
    getRegisterCodeListValuesOrEmpty("brukergrupper", lang),
  ]);
  return { formal, brukergrupper };
}

export async function getCoverageData(url: string): Promise<string> {
  "use cache";
  cacheLife("days");
  const body = await fetchText(url, { method: "GET" });
  return body;
}
