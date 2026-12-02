import { type NextRequest, NextResponse } from "next/server";
import { DEFAULT_LOCALE, isLocale, withLocale } from "@/lib/i18n";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isLocale(pathname.split("/")[1])) return;

  const url = request.nextUrl.clone();
  url.pathname = withLocale(pathname, DEFAULT_LOCALE);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/",
    "/((?!_next|bff|favicon\\.ico|sitemap\\.xml|robots\\.txt|.*\\.[^/]+$).*)",
  ],
};
