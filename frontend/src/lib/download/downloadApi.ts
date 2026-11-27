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

function validatedUuid(uuid: string): string {
  if (!UUID_PATTERN.test(uuid)) {
    throw new DownloadInputError("Invalid dataset UUID");
  }
  return uuid.toLowerCase();
}

const V3_CAPABILITIES_SUFFIX = /capabilities\/*$/;

/**
 * Endepunkter for et datasett, med stier hardkodet per versjon. Lenker
 * (`_links`/`rel`) i svarene brukes ikke.
 *
 * v4 finnes kun hos Geonorge og brukes for Ansattporten-brukere når
 * nedlastings-API-et er vårt eget (står i ALLOWED_DOWNLOAD_CLIENTS). Alle andre
 * bruker v3-kontrakten, som også andre virksomheters nedlastings-API-er følger;
 * der utledes basen fra capabilitiesUrl (alt før `capabilities/`).
 */
export function downloadApiEndpoints(
  provider: AuthProvider | null,
  capabilitiesUrl: string,
  uuid: string,
) {
  const url = parseHttpUrl(capabilitiesUrl);
  if (
    !url ||
    capabilitiesUrl.includes("?") ||
    !V3_CAPABILITIES_SUFFIX.test(url.pathname)
  ) {
    throw new DownloadInputError("Invalid capabilities URL");
  }
  const id = validatedUuid(uuid);

  if (provider === "ansattporten" && isTokenDestinationAllowed(url.href)) {
    const origin = url.origin;
    return {
      version: "v4" as DownloadApiVersion,
      capabilities: `${origin}/api/v4/datasets/${id}/capabilities`,
      areas: `${origin}/api/v4/datasets/${id}/codelists/area`,
      order: (restricted: boolean) =>
        `${origin}/api/v4/orders${restricted ? "/restricted" : ""}`,
    };
  }

  const base = `${url.origin}${url.pathname.replace(V3_CAPABILITIES_SUFFIX, "")}`;
  return {
    version: "v3" as DownloadApiVersion,
    capabilities: `${base}capabilities/${id}`,
    areas: `${base}codelists/area/${id}`,
    order: (_restricted: boolean) => `${base}order`,
  };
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
});

export type DownloadApiCapabilities = z.infer<typeof CapabilitiesSchema>;

const FormatOptionSchema = z.object({ name: z.string() });

const AreaCodelistEntrySchema = z.object({
  type: z.string().nullish(),
  name: z.string(),
  code: z.string(),
  projections: z
    .array(
      z.object({
        code: z.string(),
        name: z.string(),
        codespace: z.string().nullish(),
        formats: z.array(FormatOptionSchema).nullish(),
      }),
    )
    .nullish(),
  formats: z.array(FormatOptionSchema).nullish(),
});

export type DownloadApiAreaCodelistEntry = z.infer<
  typeof AreaCodelistEntrySchema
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

export function getAreas(url: string): Promise<DownloadApiAreaCodelistEntry[]> {
  return getJson(url, z.array(AreaCodelistEntrySchema));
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
