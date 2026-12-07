import { type NextRequest, NextResponse } from "next/server";
import { resolveAuthProvider } from "@/app/bff/auth/providerCookie";
import { checkDownloadAccess } from "@/lib/download/downloadService";
import { resolveDownloadToken } from "../../downloadToken";

// Tilgangssjekk for GeoID. Ansattporten bruker samme kode via
// order-restricted/can-order, der ztoperator legger på tokenet.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ uuid: string }> },
) {
  const { uuid } = await params;
  const provider = resolveAuthProvider(request);

  try {
    const access = await checkDownloadAccess(provider, uuid, () =>
      resolveDownloadToken(request, provider),
    );
    return NextResponse.json(
      { access },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    // Kan ikke sjekke (f.eks. ukjent datasett eller metadata utilgjengelig).
    // Svarer "unknown", så brukeren ikke stoppes av en feil i selve sjekken.
    console.warn(`Could not check download access for ${uuid}`, error);
    return NextResponse.json(
      { access: "unknown" },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
