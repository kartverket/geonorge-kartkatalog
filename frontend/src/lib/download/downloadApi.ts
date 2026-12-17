import { z } from "zod";
import type { AuthProvider } from "@/lib/authProvider";

// Kun for serverkode: snakker direkte med nedlastings-API-ene og kan sende brukerens token videre.

export type DownloadApiVersion = "v3" | "v4";

/** Ugyldig input fra klienten. */
export class DownloadInputError extends Error {}

/** Feil fra eller mot nedlastings-API-et. */
export class DownloadApiError extends Error {
  readonly status: number | null;
  readonly body: string | null;

  constructor(
    message: string,
    {
      status = null,
      body = null,
      cause,
    }: { status?: number | null; body?: string | null; cause?: unknown } = {},
  ) {
    super(message, { cause });
    this.status = status;
    this.body = body;
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const JSON_TIMEOUT_MS = 15_000;
const ORDER_TIMEOUT_MS = 60_000;
const AVAILABILITY_TIMEOUT_MS = 3_000;
const CAN_ORDER_TIMEOUT_MS = 5_000;

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      !url.hostname ||
      url.hash ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export function validatedUuid(uuid: string): string {
  if (!UUID_PATTERN.test(uuid)) {
    throw new DownloadInputError("Invalid dataset UUID");
  }
  return uuid.toLowerCase();
}

const AREA_REL = "http://rel.geonorge.no/download/area";
const ORDER_REL = "http://rel.geonorge.no/download/order";
const PROJECTION_REL = "http://rel.geonorge.no/download/projection";
const FORMAT_REL = "http://rel.geonorge.no/download/format";

/**
 * Første capabilities-kall for et datasett. Resten (områder, bestilling) følger
 * lenkene (`rel`) i capabilities-svaret.
 *
 * v4 finnes kun hos Geonorge og brukes for Ansattporten-brukere når
 * nedlastings-API-et er vårt eget (står i ALLOWED_DOWNLOAD_CLIENTS). Da
 * hardkodes inngangen til v4, og capabilitiesUrl fra metadata brukes kun for
 * origin. Alle andre (GeoID, anonyme og andre virksomheters nedlastings-API-er)
 * bruker capabilitiesUrl fra metadata, som følger v3-kontrakten.
 */
export function capabilitiesEndpoint(
  provider: AuthProvider | null,
  capabilitiesUrl: string,
  uuid: string,
): { version: DownloadApiVersion; url: string } {
  const url = parseHttpUrl(capabilitiesUrl);
  if (!url || capabilitiesUrl.includes("?")) {
    throw new DownloadInputError("Invalid capabilities URL");
  }
  const id = validatedUuid(uuid);

  if (provider === "ansattporten" && isTokenDestinationAllowed(url.href)) {
    return {
      version: "v4",
      url: `${url.origin}/api/v4/datasets/${id}/capabilities`,
    };
  }

  return { version: "v3", url: `${url.href.replace(/\/+$/, "")}/${id}` };
}

/**
 * * Adressen til tilgangssjekken (`can-order`). Ansattporten bruker v4, GeoID bruker v3
 *  under capabilities-adressen fra metadata. Null når nedlastings-API-et ikke er vårt
 *  eget, siden brukerens token sendes med.
 */
export function canOrderEndpoint(
  provider: AuthProvider,
  capabilitiesUrl: string,
  uuid: string,
): string | null {
  const url = parseHttpUrl(capabilitiesUrl);
  if (!url || !isTokenDestinationAllowed(url.href)) return null;
  const id = validatedUuid(uuid);

  return provider === "ansattporten"
    ? `${url.origin}/api/v4/datasets/${id}/can-order`
    : `${url.href.replace(/\/+$/, "")}/${id}/can-order`;
}

function allowedTokenOrigins(): Set<string> {
  const origins = new Set<string>();
  for (const value of (process.env.ALLOWED_DOWNLOAD_CLIENTS ?? "").split(",")) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const url = parseHttpUrl(trimmed);
    if (url?.protocol !== "https:" || url.pathname !== "/" || url.search) {
      console.error(
        `Ignoring invalid ALLOWED_DOWNLOAD_CLIENTS entry: ${trimmed}`,
      );
      continue;
    }
    origins.add(url.origin);
  }
  return origins;
}

/** Brukerens token sendes kun til HTTPS-origins i ALLOWED_DOWNLOAD_CLIENTS. */
export function isTokenDestinationAllowed(url: string): boolean {
  const parsed = parseHttpUrl(url);
  return (
    parsed !== null &&
    parsed.protocol === "https:" &&
    allowedTokenOrigins().has(parsed.origin)
  );
}

const CapabilitiesSchema = z.object({
  supportsPolygonSelection: z.boolean().default(false),
  supportsDownloadBundling: z.boolean().default(false),
  deliveryNotificationByEmail: z.boolean().default(false),
  accessConstraintRequiredRole: z.string().nullish(),
  mapSelectionLayer: z.string().nullish(),
  // Oppgis i km², og bare når datasettet støtter polygon
  maxArea: z.number().nullish(),
  _links: z
    .array(z.object({ href: z.string().nullish(), rel: z.string().nullish() }))
    .nullish(),
});

export type DownloadApiCapabilities = z.infer<typeof CapabilitiesSchema>;

const FormatOptionSchema = z.object({ name: z.string() });

const ProjectionCodelistEntrySchema = z.object({
  code: z.string(),
  name: z.string(),
  codespace: z.string().nullish(),
  formats: z.array(FormatOptionSchema).nullish(),
});

export type DownloadApiProjectionCodelistEntry = z.infer<
  typeof ProjectionCodelistEntrySchema
>;

const AreaCodelistEntrySchema = z.object({
  type: z.string().nullish(),
  name: z.string(),
  code: z.string(),
  projections: z.array(ProjectionCodelistEntrySchema).nullish(),
  formats: z.array(FormatOptionSchema).nullish(),
});

export type DownloadApiAreaCodelistEntry = z.infer<
  typeof AreaCodelistEntrySchema
>;

const FormatCodelistEntrySchema = z.object({
  name: z.string(),
  projections: z.array(z.object({ code: z.string() })).nullish(),
});

export type DownloadApiFormatCodelistEntry = z.infer<
  typeof FormatCodelistEntrySchema
>;

const OrderReceiptFileSchema = z.object({
  status: z.string().nullish(),
  downloadUrl: z.string().nullish(),
  name: z.string().nullish(),
  areaName: z.string().nullish(),
  projectionName: z.string().nullish(),
  format: z.string().nullish(),
  metadataUuid: z.string().nullish(),
  metadataName: z.string().nullish(),
  fileId: z.string().nullish(),
  isRestricted: z.boolean().nullish(),
});

const OrderReceiptSchema = z.object({
  referenceNumber: z.string().nullish(),
  files: z.array(OrderReceiptFileSchema).nullish(),
});

export type DownloadApiOrderReceipt = z.infer<typeof OrderReceiptSchema>;
export type DownloadApiOrderReceiptFile = z.infer<
  typeof OrderReceiptFileSchema
>;

export type DownloadApiOrderLine = {
  metadataUuid: string;
  areas: { code: string; name: string; type: string | null }[];
  projections: { code: string; name: string; codespace: string | null }[];
  formats: { name: string }[];
  usagePurpose: string[];
  coordinates?: string;
};

export type DownloadApiOrder = {
  email: string;
  usageGroup: string;
  softwareClient: string;
  orderLines: DownloadApiOrderLine[];
};

async function send(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new DownloadApiError(`Download API request to ${url} failed`, {
      cause: error,
    });
  }
}

async function readJson<T>(
  response: Response,
  url: string,
  schema: z.ZodType<T>,
): Promise<T> {
  if (!response.ok) {
    const body = await response.text().catch(() => null);
    throw new DownloadApiError(
      `Download API request to ${url} failed with status ${response.status}`,
      { status: response.status, body },
    );
  }

  try {
    return schema.parse(await response.json());
  } catch (error) {
    throw new DownloadApiError(
      `Failed to parse download API response from ${url}`,
      { cause: error },
    );
  }
}

async function getJson<T>(url: string, schema: z.ZodType<T>): Promise<T> {
  const response = await send(
    url,
    { headers: { Accept: "application/json" } },
    JSON_TIMEOUT_MS,
  );
  return readJson(response, url, schema);
}

export function getCapabilities(url: string): Promise<DownloadApiCapabilities> {
  return getJson(url, CapabilitiesSchema);
}

function linkFor(
  capabilities: DownloadApiCapabilities,
  rel: string,
): string | null {
  const href = capabilities._links?.find((link) => link.rel === rel)?.href;
  if (!href) return null;
  if (!parseHttpUrl(href)) {
    throw new DownloadApiError(`Invalid ${rel} link in capabilities: ${href}`);
  }
  return href;
}

export function areaCodelistUrl(
  capabilities: DownloadApiCapabilities,
): string | null {
  return linkFor(capabilities, AREA_REL);
}

export function orderUrl(capabilities: DownloadApiCapabilities): string | null {
  return linkFor(capabilities, ORDER_REL);
}

export function projectionCodelistUrl(
  capabilities: DownloadApiCapabilities,
): string | null {
  return linkFor(capabilities, PROJECTION_REL);
}

export function formatCodelistUrl(
  capabilities: DownloadApiCapabilities,
): string | null {
  return linkFor(capabilities, FORMAT_REL);
}

export function getAreas(url: string): Promise<DownloadApiAreaCodelistEntry[]> {
  return getJson(url, z.array(AreaCodelistEntrySchema));
}

export function getProjections(
  url: string,
): Promise<DownloadApiProjectionCodelistEntry[]> {
  return getJson(url, z.array(ProjectionCodelistEntrySchema));
}

export function getFormats(
  url: string,
): Promise<DownloadApiFormatCodelistEntry[]> {
  return getJson(url, z.array(FormatCodelistEntrySchema));
}

export async function placeOrder(
  url: string,
  order: DownloadApiOrder,
  token: string | null,
): Promise<DownloadApiOrderReceipt> {
  if (token && !isTokenDestinationAllowed(url)) {
    throw new DownloadApiError(
      "Access token cannot be sent to a non-allowlisted download client",
    );
  }

  const response = await send(
    url,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(order),
    },
    ORDER_TIMEOUT_MS,
  );
  return readJson(response, url, OrderReceiptSchema);
}

export type DownloadAvailability = "available" | "unavailable" | "unknown";

export async function checkAvailability(
  url: string,
): Promise<DownloadAvailability> {
  if (!parseHttpUrl(url)) return "unknown";
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(AVAILABILITY_TIMEOUT_MS),
    });
    await response.body?.cancel();
    if (response.ok) return "available";
    if (response.status === 404 || response.status === 410) {
      return "unavailable";
    }
    return "unknown";
  } catch (error) {
    console.warn(`Download availability check failed for ${url}`, error);
    return "unknown";
  }
}

export type CanOrderResult = "allowed" | "denied" | "unknown";

/**
 * Spør nedlastings-API-et (v4) om brukeren har rolle til å bestille datasettet.
 * Alt annet enn 204 (tillatt) og 403 (mangler rolle) gir "unknown", slik at
 * brukeren ikke stoppes når sjekken ikke kan gjøres.
 */
export async function checkCanOrder(
  url: string,
  token: string,
): Promise<CanOrderResult> {
  if (!isTokenDestinationAllowed(url)) return "unknown";

  try {
    const response = await send(
      url,
      { headers: { Authorization: `Bearer ${token}` } },
      CAN_ORDER_TIMEOUT_MS,
    );
    await response.body?.cancel();
    if (response.status === 204) return "allowed";
    if (response.status === 403) return "denied";
    console.warn(
      `Can-order check for ${url} returned ${response.status}` +
        (response.redirected ? ` after redirect to ${response.url}` : ""),
    );
    return "unknown";
  } catch (error) {
    console.warn(`Can-order check failed for ${url}`, error);
    return "unknown";
  }
}
