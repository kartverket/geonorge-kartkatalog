import { type NextRequest, NextResponse } from "next/server";
import { clearAuthProviderCookieIfMatches } from "../auth/providerCookie";

const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function organizationNameFromDetails(details: unknown): string | null {
  if (!Array.isArray(details) || !isRecord(details[0])) return null;

  const authorizedParties = details[0].authorized_parties;
  if (!Array.isArray(authorizedParties) || !isRecord(authorizedParties[0])) {
    return null;
  }

  const party = authorizedParties[0];
  if (!isRecord(party.orgno)) return null;

  const organizationId = party.orgno.ID;
  const name = party.name;
  if (
    typeof organizationId === "string" &&
    /^[^:]+:\d{9}$/.test(organizationId) &&
    typeof name === "string" &&
    name.trim()
  ) {
    return name;
  }
  return null;
}

// Leser claims fra Ansattporten-tokenet. Tokenet er allerede validert av
// ztoperator før denne ruten nås; signaturen sjekkes derfor ikke her.
function getTokenClaims(request: NextRequest): Record<string, unknown> | null {
  const token =
    request.headers.get("authorization")?.match(BEARER_PATTERN)?.[1] ??
    request.cookies.get("BearerToken")?.value;
  const payload = token?.split(".")[1];
  if (!payload) return null;

  try {
    const claims: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    return isRecord(claims) ? claims : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const claims = getTokenClaims(request);
  const name = typeof claims?.name === "string" ? claims.name.trim() : null;
  const organizationName = organizationNameFromDetails(
    claims?.authorization_details,
  );

  if (!name || !organizationName) {
    const response = NextResponse.json({ authenticated: false });
    clearAuthProviderCookieIfMatches(request, response, "ansattporten");
    return response;
  }

  return NextResponse.json({
    authenticated: true,
    user: { name, organizationName },
  });
}
