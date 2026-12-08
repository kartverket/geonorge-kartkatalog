import { NextResponse } from "next/server";
import { getMetadata, HttpError } from "@/app/api";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ uuid: string }> },
) {
  const { uuid } = await params;
  const requestedLang = new URL(request.url).searchParams.get("lang");
  const lang = isLocale(requestedLang) ? requestedLang : DEFAULT_LOCALE;

  try {
    const metadata = await getMetadata(uuid, false, lang);
    return NextResponse.json(metadata);
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    return NextResponse.json(
      { error: "Could not fetch metadata." },
      { status: 500 },
    );
  }
}
