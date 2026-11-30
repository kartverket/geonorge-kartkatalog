import { connection, NextResponse } from "next/server";
import { getKatalogUrl } from "@/app/api";
import {
  setAuthProviderCookie,
  setBearerTokenCookie,
} from "@/app/bff/auth/providerCookie";
import { basePath } from "@/lib/basePath";

// Kun for lokal utvikling: henter et token fra mock-autentiseringstjenesten som kjører sammen med nedlastings-API-et
export async function GET() {
  await connection();
  if (process.env.NEXT_PUBLIC_MOCK_AUTH_ENABLED !== "true") {
    return new NextResponse(null, { status: 404 });
  }

  const authBaseUrl = process.env.AUTH_BASE_URL;
  if (!authBaseUrl) {
    return new Response("AUTH_BASE_URL is not set", { status: 500 });
  }

  const tokenResponse = await fetch(new URL("/default/token", authBaseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: "kartkatalog",
      client_secret: "x",
      scope: "test",
    }),
    cache: "no-store",
  });
  if (!tokenResponse.ok) {
    return new Response(
      `Mock token request failed with status ${tokenResponse.status}`,
      { status: 502 },
    );
  }

  const tokenBody: unknown = await tokenResponse.json();
  const response = NextResponse.redirect(getKatalogUrl(basePath || "/"));

  if (
    typeof tokenBody === "object" &&
    tokenBody !== null &&
    "access_token" in tokenBody &&
    typeof tokenBody.access_token === "string"
  ) {
    setBearerTokenCookie(response, tokenBody.access_token);
    setAuthProviderCookie(response, "mock");
  }

  return response;
}
