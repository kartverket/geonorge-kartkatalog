import { type NextRequest, NextResponse } from "next/server";
import { getKatalogUrl } from "@/app/api";
import { basePath } from "@/lib/basePath";
import { setAuthProviderCookie } from "../../providerCookie";

export function GET(request: NextRequest) {
  const response = NextResponse.redirect(
    getKatalogUrl(basePath ? `${basePath}` : "/"),
  );
  if (request.cookies.has("BearerToken")) {
    setAuthProviderCookie(response, "ansattporten");
  }
  return response;
}
