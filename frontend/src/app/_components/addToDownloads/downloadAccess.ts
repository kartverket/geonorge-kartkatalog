import { z } from "zod";
import type { DownloadItem } from "@/app/_components/addToDownloads/downloadStorage";
import type { AuthProvider } from "@/lib/authProvider";
import { bffPath } from "@/lib/basePath";

const DownloadAccessSchema = z.object({
  access: z.enum(["allowed", "denied", "unknown"]),
});

export type DownloadAccess = z.infer<typeof DownloadAccessSchema>["access"];

// Svarer ikke BFF innen fristen, blir svaret "unknown", så knappen ikke blir hengende
const ACCESS_CHECK_TIMEOUT_MS = 10_000;

/** Spør BFF om brukeren har rolle til å laste ned datasettet. Feil gir "unknown". */
export async function fetchDownloadAccess(
  uuid: string,
  provider: AuthProvider,
): Promise<DownloadAccess> {
  // Ansattporten må gå via order-restricted, der ztoperator legger på tokenet
  const path =
    provider === "ansattporten" ? "order-restricted/can-order" : "can-order";
  try {
    const response = await fetch(
      `${bffPath}/download/${path}/${encodeURIComponent(uuid)}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(ACCESS_CHECK_TIMEOUT_MS),
      },
    );
    if (!response.ok) return "unknown";
    const parsed = DownloadAccessSchema.safeParse(await response.json());
    return parsed.success ? parsed.data.access : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * uuid-ene til begrensede datasett brukeren mangler rolle for. Åpne datasett sjekkes
 * ikke. Får vi ikke svar, regnes datasettet som tilgjengelig, og en eventuell
 * tilgangsfeil kommer ved bestilling.
 */
export async function findDeniedUuids(
  items: DownloadItem[],
  provider: AuthProvider,
): Promise<Set<string>> {
  const restrictedItems = items.filter(
    (item) => item.accessType?.toLocaleLowerCase() !== "open",
  );
  const results = await Promise.all(
    restrictedItems.map(
      async (item) =>
        [item.uuid, await fetchDownloadAccess(item.uuid, provider)] as const,
    ),
  );
  return new Set(
    results.filter(([, access]) => access === "denied").map(([uuid]) => uuid),
  );
}
