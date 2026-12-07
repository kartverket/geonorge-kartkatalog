import { type NextRequest, NextResponse } from "next/server";
import type { AuthProvider } from "@/lib/authProvider";
import { checkDownloadAccess } from "@/lib/download/downloadService";
import { resolveDownloadToken } from "./downloadToken";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Lager GET-handleren for tilgangssjekken. Hver rute har sin faste innlogging, så sjekken
 * bruker samme innlogging som nettleseren valgte, og ikke den som står i cookien.
 */
export function canOrderHandler(provider: AuthProvider) {
  return async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ uuid: string }> },
  ) {
    const { uuid } = await params;

    try {
      const access = await checkDownloadAccess(provider, uuid, () =>
        resolveDownloadToken(request, provider),
      );
      return NextResponse.json({ access }, { headers: NO_STORE });
    } catch (error) {
      // Kan ikke sjekke (f.eks. ukjent datasett eller metadata utilgjengelig).
      // Svarer "unknown", så brukeren ikke stoppes av en feil i selve sjekken.
      console.warn(`Could not check download access for ${uuid}`, error);
      return NextResponse.json({ access: "unknown" }, { headers: NO_STORE });
    }
  };
}
