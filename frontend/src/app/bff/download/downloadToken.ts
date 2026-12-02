import type { NextRequest } from "next/server";
import { getGeoIdAccessToken } from "@/app/api";
import type { AuthProvider } from "@/lib/authProvider";

const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

/**
 * Finner brukerens token for nedlastings-API-et. Ansattporten-tokenet legges
 * på av ztoperator, mens GeoID-tokenet hentes fra backend-sesjonen.
 * Kaster HttpError (401) hvis GeoID-sesjonen er ugyldig eller utløpt.
 */
export async function resolveDownloadToken(
  request: NextRequest,
  provider: AuthProvider | null,
): Promise<string | null> {
  if (provider === "ansattporten") {
    return (
      request.headers.get("authorization")?.match(BEARER_PATTERN)?.[1] ?? null
    );
  }

  if (provider === "geoid") {
    const cookie = request.headers.get("cookie");
    return cookie ? getGeoIdAccessToken(cookie) : null;
  }

  return null;
}
