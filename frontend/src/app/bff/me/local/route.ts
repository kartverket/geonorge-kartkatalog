import { connection, type NextRequest, NextResponse } from "next/server";
import { resolveAuthProvider } from "../../auth/providerCookie";

// Kun for lokal utvikling med mock-innlogging
export async function GET(request: NextRequest) {
  await connection();
  if (process.env.NEXT_PUBLIC_MOCK_AUTH_ENABLED !== "true") {
    return NextResponse.json({}, { status: 404 });
  }

  if (
    request.cookies.has("BearerToken") &&
    resolveAuthProvider(request) === "mock"
  ) {
    return NextResponse.json({
      authenticated: true,
      user: {
        name: "Mock McMockesnen",
        organizationName: "Organisasjonen min",
      },
    });
  }
  return NextResponse.json({ authenticated: false });
}
