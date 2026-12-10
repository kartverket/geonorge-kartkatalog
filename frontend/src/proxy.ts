import { type NextRequest, NextResponse } from "next/server";
import { isLocale, normalizeLegacyMetadataPath, withLocale } from "@/lib/i18n";
import { CULTURE_COOKIE, resolveLocale } from "@/lib/i18n/culture";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const lowercased = normalizeLegacyMetadataPath(pathname);
  if (lowercased) {
    const url = request.nextUrl.clone();
    url.pathname = lowercased;
    return NextResponse.redirect(url, 301);
  }

  if (isLocale(pathname.split("/")[1])) return;

  const locale = resolveLocale(
    request.cookies.get(CULTURE_COOKIE)?.value,
    request.headers.get("accept-language"),
  );
  const url = request.nextUrl.clone();
  url.pathname = withLocale(pathname, locale);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/",
    "/((?!_next|bff|favicon\\.ico|sitemap\\.xml|robots\\.txt|.*\\.[^/]+$).*)",
  ],
};
