import { type NextRequest, NextResponse } from "next/server";
import { HttpError } from "@/app/api";
import { resolveAuthProvider } from "@/app/bff/auth/providerCookie";
import { resolveDownloadToken } from "@/app/bff/download/downloadToken";
import type { AuthProvider } from "@/lib/authProvider";
import { isTokenDestinationAllowed } from "@/lib/download/downloadApi";

const REQUEST_TIMEOUT_MS = 30_000;
const PASSTHROUGH_ERROR_STATUSES = new Set([401, 403, 404]);

function downloadBaseUrl(): string | null {
  const first = process.env.ALLOWED_DOWNLOAD_CLIENTS?.split(",")[0]?.trim();
  return first || null;
}

export async function proxyUserRoles(
  request: NextRequest,
  expectedProvider: AuthProvider,
  path: string,
) {
  const provider = resolveAuthProvider(request);
  if (provider !== expectedProvider) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  const baseUrl = downloadBaseUrl();
  if (!baseUrl) {
    console.error("ALLOWED_DOWNLOAD_CLIENTS is not configured");
    return NextResponse.json(
      { error: "Roles not available." },
      { status: 500 },
    );
  }
  const url = new URL(path, baseUrl).href;
  if (!isTokenDestinationAllowed(url)) {
    console.error(`Roles URL ${url} is not an allowed download client`);
    return NextResponse.json(
      { error: "Roles not available." },
      { status: 500 },
    );
  }

  let token: string | null;
  try {
    token = await resolveDownloadToken(request, provider);
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      token = null;
    } else {
      throw error;
    }
  }
  if (!token) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.any([
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        request.signal,
      ]),
    });
  } catch (error) {
    console.warn(`Roles request to ${url} failed`, error);
    return NextResponse.json(
      { error: "Upstream roles error" },
      { status: 502 },
    );
  }

  if (!upstream.ok) {
    await upstream.body?.cancel();
    const status = PASSTHROUGH_ERROR_STATUSES.has(upstream.status)
      ? upstream.status
      : 502;
    if (status === 502) {
      console.warn(`Roles request to ${url} failed with ${upstream.status}`);
    }
    return NextResponse.json({ error: "Roles request failed." }, { status });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type":
        upstream.headers.get("content-type") ?? "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
