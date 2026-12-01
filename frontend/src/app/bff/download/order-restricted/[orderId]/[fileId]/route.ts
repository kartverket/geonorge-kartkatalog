import { type NextRequest, NextResponse } from "next/server";
import { HttpError } from "@/app/api";
import { resolveAuthProvider } from "@/app/bff/auth/providerCookie";
import { isTokenDestinationAllowed } from "@/lib/download/downloadApi";
import { resolveDownloadToken } from "../../../downloadToken";

const ID_PATTERN = /^[\w-]+$/;
const CONNECT_TIMEOUT_MS = 30_000;
const FORWARDED_REQUEST_HEADERS = ["range", "if-range"];
const FORWARDED_RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "content-disposition",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified",
];
const PASSTHROUGH_ERROR_STATUSES = new Set([401, 403, 404, 410, 416]);

function downloadBaseUrl(): string | null {
  const first = process.env.ALLOWED_DOWNLOAD_CLIENTS?.split(",")[0]?.trim();
  return first || null;
}

export const GET = async (
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string; fileId: string }> },
) => {
  const { orderId, fileId } = await params;
  if (!ID_PATTERN.test(orderId) || !ID_PATTERN.test(fileId)) {
    return NextResponse.json({ error: "Invalid file." }, { status: 400 });
  }

  const baseUrl = downloadBaseUrl();
  if (!baseUrl) {
    console.error("ALLOWED_DOWNLOAD_CLIENTS is not configured");
    return NextResponse.json(
      { error: "Download not available." },
      { status: 500 },
    );
  }
  const fileUrl = new URL(
    `/api/v4/orders/restricted/${orderId}/${fileId}`,
    baseUrl,
  ).href;
  if (!isTokenDestinationAllowed(fileUrl)) {
    console.error(`Download URL ${fileUrl} is not an allowed download client`);
    return NextResponse.json(
      { error: "Download not available." },
      { status: 500 },
    );
  }

  let token: string | null;
  try {
    token = await resolveDownloadToken(request, resolveAuthProvider(request));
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

  const headers = new Headers({ Authorization: `Bearer ${token}` });
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  // Tidsavbruddet gjelder kun til svaret starter, slik at store filer ikke
  // avbrytes midt i strømmingen. Avbryter nettleseren, avbrytes også kallet.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CONNECT_TIMEOUT_MS);
  let upstream: Response;
  console.log(`Starting download from ${fileUrl}`);
  try {
    upstream = await fetch(fileUrl, {
      headers,
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, request.signal]),
    });
  } catch (error) {
    console.warn(`Download request to ${fileUrl} failed`, error);
    return NextResponse.json(
      { error: "Upstream download error" },
      { status: 502 },
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    const status = PASSTHROUGH_ERROR_STATUSES.has(upstream.status)
      ? upstream.status
      : 502;
    if (status === 502) {
      console.warn(
        `Download request to ${fileUrl} failed with status ${upstream.status}`,
      );
    }
    return NextResponse.json({ error: "Download failed." }, { status });
  }

  const responseHeaders = new Headers({ "Cache-Control": "private, no-store" });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  if (!responseHeaders.has("content-type")) {
    responseHeaders.set("Content-Type", "application/octet-stream");
  }
  if (!responseHeaders.has("content-disposition")) {
    responseHeaders.set(
      "Content-Disposition",
      `attachment; filename="${fileId}"`,
    );
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
};
