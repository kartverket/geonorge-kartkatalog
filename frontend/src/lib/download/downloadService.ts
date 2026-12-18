import { getGeonorgeDownloadUrl } from "@/app/[lang]/metadata/[uuid]/_utils/distributions";
import { findMetadata, HttpError } from "@/app/api";
import type { AuthProvider } from "@/lib/authProvider";
import { bffPath } from "@/lib/basePath";
import type {
  DownloadFormatOption,
  DownloadOptions,
  DownloadOrderFailureCode,
  DownloadOrderRequest,
  DownloadOrderResult,
  DownloadProjectionOption,
} from "@/lib/schemas/download";
import {
  areaCodelistUrl,
  type CanOrderResult,
  canOrderEndpoint,
  capabilitiesEndpoint,
  checkAvailability,
  checkCanOrder,
  DownloadApiError,
  type DownloadApiVersion,
  DownloadInputError,
  formatCodelistUrl,
  getAreas,
  getCapabilities,
  getFormats,
  getProjections,
  orderUrl,
  placeOrder,
  projectionCodelistUrl,
  validatedUuid,
} from "./downloadApi";
import type {
  DownloadApiCapabilities,
  DownloadApiFormatCodelistEntry,
  DownloadApiOrderLine,
  DownloadApiOrderReceiptFile,
  DownloadApiProjectionCodelistEntry,
} from "./downloadApiSchemas";

// Kun for serverkode.

export class DownloadAuthenticationRequiredError extends Error {
  constructor() {
    super("Authentication is required for restricted downloads");
  }
}

// v3 svarer med 500 og denne teksten når brukeren mangler rolle for et begrenset datasett
const V3_MISSING_ROLE_MESSAGE = "does not have required role";

/**
 * Finner capabilities-URL-en for et datasett fra metadataen i backend, på samme
 * måte som klienten gjør. Klienten får ikke bestemme URL-en selv, siden serveren
 * da kunne blitt brukt til å sende forespørsler til vilkårlige verter (SSRF).
 */
async function resolveCapabilitiesUrl(uuid: string): Promise<string> {
  const id = validatedUuid(uuid);
  let metadata: Awaited<ReturnType<typeof findMetadata>>;
  try {
    metadata = await findMetadata(id);
  } catch (error) {
    throw new DownloadApiError(`Could not fetch metadata for dataset ${id}`, {
      status: error instanceof HttpError ? error.status : null,
      cause: error,
    });
  }

  const url = metadata && getGeonorgeDownloadUrl(metadata.distributionGroups);
  if (!url) {
    throw new DownloadInputError(`Dataset ${id} has no download service`);
  }
  return url;
}

/**
 * Projeksjoner og formater for tegnet område (polygon), fra projeksjonslisten
 * til datasettet. Projeksjoner uten formater får formatene fra formatlisten,
 * og tas ut hvis de fortsatt ikke har noen. Null når projeksjonslisten mangler
 * eller ikke kan hentes. Ved null eller tom liste bruker klienten det
 * landsdekkende området.
 */
async function getPolygonProjections(
  capabilities: DownloadApiCapabilities,
  uuid: string,
): Promise<DownloadProjectionOption[] | null> {
  let projections: DownloadApiProjectionCodelistEntry[];
  try {
    const projectionsUrl = projectionCodelistUrl(capabilities);
    if (!projectionsUrl) return null;
    projections = await getProjections(projectionsUrl);
  } catch (error) {
    if (!(error instanceof DownloadApiError)) throw error;
    console.warn(
      `Could not fetch projection codelist for dataset ${uuid}, falling back to nationwide area`,
      error,
    );
    return null;
  }

  const formatsByProjection = projections.some((p) => !p.formats?.length)
    ? await getFormatsByProjection(capabilities, uuid)
    : new Map<string, DownloadFormatOption[]>();

  // Projeksjoner uten formater kan ikke bestilles, så de vises ikke
  return projections
    .map((projection) =>
      toProjectionOption(
        projection,
        formatsByProjection.get(projection.code) ?? [],
      ),
    )
    .filter((projection) => projection.formats.length > 0);
}

/**
 * Formatlisten gruppert på projeksjonskode. Feil her skal ikke forkaste
 * projeksjonslisten, så da returneres et tomt oppslag.
 */
async function getFormatsByProjection(
  capabilities: DownloadApiCapabilities,
  uuid: string,
): Promise<Map<string, DownloadFormatOption[]>> {
  try {
    const formatsUrl = formatCodelistUrl(capabilities);
    if (!formatsUrl) return new Map();
    return groupFormatsByProjection(await getFormats(formatsUrl));
  } catch (error) {
    if (!(error instanceof DownloadApiError)) throw error;
    console.warn(
      `Could not fetch format codelist for dataset ${uuid}, projections without formats get none`,
      error,
    );
    return new Map();
  }
}

function groupFormatsByProjection(
  formats: DownloadApiFormatCodelistEntry[],
): Map<string, DownloadFormatOption[]> {
  const result = new Map<string, DownloadFormatOption[]>();
  for (const format of formats) {
    for (const projection of format.projections ?? []) {
      const list = result.get(projection.code) ?? [];
      list.push({ name: format.name });
      result.set(projection.code, list);
    }
  }
  return result;
}

// Bruker projeksjonens egne formater, eller fallbackFormats når den ikke har noen
function toProjectionOption(
  projection: DownloadApiProjectionCodelistEntry,
  fallbackFormats: DownloadFormatOption[],
): DownloadProjectionOption {
  const formats = projection.formats?.length
    ? projection.formats
    : fallbackFormats;
  return {
    code: projection.code,
    name: projection.name,
    codespace: projection.codespace ?? null,
    formats: formats.map((format) => ({ name: format.name })),
  };
}

export async function getDownloadOptions(
  provider: AuthProvider | null,
  uuid: string,
): Promise<DownloadOptions> {
  const capabilitiesUrl = await resolveCapabilitiesUrl(uuid);
  const endpoint = capabilitiesEndpoint(provider, capabilitiesUrl, uuid);
  const capabilities = await getCapabilities(endpoint.url);
  const areasUrl = areaCodelistUrl(capabilities);
  if (!areasUrl) {
    console.warn(
      `No area codelist link found for dataset ${uuid}, returning no areas`,
    );
  }
  const [areas, polygonProjections] = await Promise.all([
    areasUrl ? getAreas(areasUrl) : [],
    capabilities.supportsPolygonSelection
      ? getPolygonProjections(capabilities, uuid)
      : null,
  ]);

  return {
    areas: areas.map((area) => ({
      area: { code: area.code, name: area.name, type: area.type ?? null },
      projections: (area.projections ?? []).map((projection) =>
        toProjectionOption(projection, area.formats ?? []),
      ),
    })),
    polygonProjections,
    supportsPolygonSelection: capabilities.supportsPolygonSelection,
    deliveryNotificationByEmail: capabilities.deliveryNotificationByEmail,
    gridSelectionLayer: capabilities.mapSelectionLayer?.trim()
      ? capabilities.mapSelectionLayer
      : null,
    maxAreaKm2: capabilities.maxArea ?? null,
  };
}

/**
 * Sjekker om brukeren kan bestille et begrenset datasett, mot Geonorges eget
 * nedlastings-API: v4 for Ansattporten og v3 for GeoID. Ikke innlogget, andre
 * nedlastings-API-er og feil gir "unknown".
 */
export async function checkDownloadAccess(
  provider: AuthProvider | null,
  uuid: string,
  getToken: () => Promise<string | null>,
): Promise<CanOrderResult> {
  if (!provider) return "unknown";

  const url = canOrderEndpoint(
    provider,
    await resolveCapabilitiesUrl(uuid),
    uuid,
  );
  if (!url) return "unknown";

  const token = await getToken();
  return token ? checkCanOrder(url, token) : "unknown";
}

type ResolvedOrderLine = {
  version: DownloadApiVersion;
  orderUrl: string;
  supportsBundling: boolean;
  restricted: boolean;
  line: DownloadApiOrderLine;
};

type OrderGroupResult = DownloadOrderResult["orders"][number];
type OrderFile = OrderGroupResult["files"][number];

async function resolveOrderLine(
  provider: AuthProvider | null,
  item: DownloadOrderRequest["items"][number],
  capabilitiesUrl: string,
): Promise<ResolvedOrderLine> {
  const endpoint = capabilitiesEndpoint(provider, capabilitiesUrl, item.uuid);
  const capabilities = await getCapabilities(endpoint.url);
  const url = orderUrl(capabilities);
  if (!url) {
    throw new DownloadApiError(`No order link found for dataset ${item.uuid}`);
  }
  const restricted = Boolean(capabilities.accessConstraintRequiredRole?.trim());

  return {
    version: endpoint.version,
    orderUrl: url,
    supportsBundling: capabilities.supportsDownloadBundling,
    restricted,
    line: {
      metadataUuid: item.uuid,
      areas: item.areas,
      projections: item.projections,
      formats: item.formats.map((format) => ({ name: format.name })),
      usagePurpose: item.usagePurpose,
      ...(item.coordinates ? { coordinates: item.coordinates } : {}),
    },
  };
}

function failureCode(
  version: DownloadApiVersion,
  error: DownloadApiError,
): DownloadOrderFailureCode {
  if (version === "v4") {
    if (error.status === 401) return "sessionExpired";
    if (error.status === 403) return "accessDenied";
  } else if (error.body?.includes(V3_MISSING_ROLE_MESSAGE)) {
    return "accessDenied";
  }
  return "generic";
}

async function verifyFile(
  file: DownloadApiOrderReceiptFile,
): Promise<DownloadApiOrderReceiptFile> {
  if (!file.status) return { ...file, status: "Failed", downloadUrl: null };
  if (file.status !== "ReadyForDownload") return file;
  // Oppstrøms tjeneste har noen ganger meldt filen klar uten å oppgi url
  if (!file.downloadUrl) return { ...file, status: "Failed" };

  const availability = await checkAvailability(file.downloadUrl);
  return availability === "unavailable"
    ? { ...file, status: "Failed", downloadUrl: null }
    : file;
}

function toOrderFile(
  file: DownloadApiOrderReceiptFile,
  orderId: string,
): OrderFile {
  let url = file.downloadUrl ?? null;

  if (file.isRestricted) {
    url = `${bffPath}/download/order-restricted/${orderId}/${file.fileId}`;
  }

  return {
    status: file.status ?? "Failed",
    downloadUrl: url,
    name: file.name ?? null,
    areaName: file.areaName ?? null,
    projectionName: file.projectionName ?? null,
    format: file.format ?? null,
    metadataUuid: file.metadataUuid ?? null,
    metadataName: file.metadataName ?? null,
  };
}

async function orderGroup(
  request: DownloadOrderRequest,
  group: ResolvedOrderLine[],
  token: string | null,
): Promise<OrderGroupResult> {
  const { version, orderUrl, restricted } = group[0];

  try {
    const receipt = await placeOrder(
      orderUrl,
      {
        email: request.email ?? "",
        usageGroup: request.usageGroup,
        softwareClient: "Kartkatalogen",
        orderLines: group.map((resolved) => resolved.line),
      },
      restricted ? token : null,
    );
    const files = await Promise.all((receipt.files ?? []).map(verifyFile));

    const orderRefNumber = receipt.referenceNumber ?? "";

    return {
      status: "ordered",
      files: files.map((file) => toOrderFile(file, orderRefNumber)),
      metadataUuids: [],
      failureCode: null,
    };
  } catch (error) {
    if (!(error instanceof DownloadApiError)) throw error;

    console.warn(`Order failed for group with url ${orderUrl}`, error);
    return {
      status: "failed",
      files: [],
      metadataUuids: group.map((resolved) => resolved.line.metadataUuid),
      failureCode: failureCode(version, error),
    };
  }
}

/**
 * Bestiller nedlasting direkte mot nedlastings-API-et. Datasett som støtter
 * bunting samles i én bestilling per endepunkt; resten bestilles hver for seg.
 * `getToken` kalles kun når bestillingen inneholder begrensede datasett.
 */
export async function orderDownloads(
  provider: AuthProvider | null,
  request: DownloadOrderRequest,
  getToken: () => Promise<string | null>,
): Promise<DownloadOrderResult> {
  const uuids = [...new Set(request.items.map((item) => item.uuid))];
  const capabilitiesUrls = new Map(
    await Promise.all(
      uuids.map(
        async (uuid) => [uuid, await resolveCapabilitiesUrl(uuid)] as const,
      ),
    ),
  );
  const resolved = await Promise.all(
    request.items.map((item) =>
      resolveOrderLine(
        provider,
        item,
        capabilitiesUrls.get(item.uuid) as string,
      ),
    ),
  );

  let token: string | null = null;
  if (resolved.some((line) => line.restricted)) {
    token = await getToken();
    if (!token) throw new DownloadAuthenticationRequiredError();
  }

  const bundles = new Map<string, ResolvedOrderLine[]>();
  const groups: ResolvedOrderLine[][] = [];
  for (const line of resolved) {
    if (!line.supportsBundling) {
      groups.push([line]);
      continue;
    }
    const key = `${line.orderUrl}|${line.restricted}`;
    const bundle = bundles.get(key);
    if (bundle) {
      bundle.push(line);
    } else {
      const created = [line];
      bundles.set(key, created);
      groups.push(created);
    }
  }

  const orders = await Promise.all(
    groups.map((group) => orderGroup(request, group, token)),
  );
  return { orders };
}
