import { type NextRequest, NextResponse } from "next/server";
import {
  DownloadApiError,
  DownloadInputError,
} from "@/lib/download/downloadApi";
import { getDownloadOptions } from "@/lib/download/downloadService";
import { resolveAuthProvider } from "../../../auth/providerCookie";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ uuid: string }> },
) {
  const { uuid } = await params;
  const capabilitiesUrl = request.nextUrl.searchParams.get("capabilitiesUrl");

  if (!capabilitiesUrl) {
    return NextResponse.json(
      { error: "Missing capabilitiesUrl" },
      { status: 400 },
    );
  }

  try {
    const options = await getDownloadOptions(
      resolveAuthProvider(request),
      uuid,
      capabilitiesUrl,
    );
    return NextResponse.json(options);
  } catch (error) {
    if (error instanceof DownloadInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!(error instanceof DownloadApiError)) {
      console.error("Could not fetch download options", error);
    }
    return NextResponse.json(
      { error: "Invalid download options response from download API." },
      { status: 502 },
    );
  }
}
