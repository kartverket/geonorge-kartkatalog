import { type NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "@/app/api";
import {
  DownloadApiError,
  DownloadInputError,
} from "@/lib/download/downloadApi";
import {
  DownloadAuthenticationRequiredError,
  orderDownloads,
} from "@/lib/download/downloadService";
import {
  type DownloadOrderRequest,
  parseDownloadOrderRequest,
} from "@/lib/schemas/download";
import { resolveAuthProvider } from "../../auth/providerCookie";
import { resolveDownloadToken } from "../downloadToken";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest) {
  let body: DownloadOrderRequest;
  try {
    body = parseDownloadOrderRequest(await request.json());
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof ZodError) {
      return NextResponse.json(
        { error: "Invalid download order." },
        { status: 400 },
      );
    }
    throw error;
  }

  const provider = resolveAuthProvider(request);

  try {
    const result = await orderDownloads(provider, body, () =>
      resolveDownloadToken(request, provider),
    );
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof DownloadInputError) {
      return NextResponse.json(
        { error: "Invalid download order." },
        { status: 400 },
      );
    }

    if (error instanceof DownloadAuthenticationRequiredError) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    if (error instanceof HttpError && error.status === 401) {
      const errorBody =
        typeof error.body === "object" &&
        error.body !== null &&
        "error" in error.body
          ? error.body
          : { error: "Authentication required" };
      const response = NextResponse.json(errorBody, { status: 401 });
      response.cookies.delete({ name: "GEOID_SESSION", path: "/" });
      return response;
    }

    if (error instanceof DownloadApiError) {
      console.warn("Download order failed", error);
      return NextResponse.json(
        { error: "Upstream download error" },
        { status: 502 },
      );
    }

    console.error("Could not order download", error);
    return NextResponse.json(
      { error: "Could not order download." },
      { status: 500 },
    );
  }
}
