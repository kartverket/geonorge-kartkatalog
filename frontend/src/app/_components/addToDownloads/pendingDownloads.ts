import type { DownloadItem } from "@/app/_components/addToDownloads/downloadStorage";

// Datasett som skal legges til etter innlogging, og siden brukeren skal tilbake til.
// sessionStorage, så det bare gjelder fanen der brukeren trykket «Logg inn og legg til».
const PENDING_DOWNLOADS_KEY = "pendingDownloadsAfterLogin";

// Lenger enn en innlogging tar. Er det eldre, var det en avbrutt innlogging
// (f.eks. tilbakeknappen fra GeoID), og det skal ikke dukke opp ved en senere innlogging.
const PENDING_DOWNLOADS_MAX_AGE_MS = 30 * 60 * 1000;

type PendingDownloads = {
  items: DownloadItem[];
  returnUrl: string;
  savedAt: number;
};

export function savePendingDownloads(items: DownloadItem[]) {
  const pending: PendingDownloads = {
    items,
    returnUrl: window.location.pathname + window.location.search,
    savedAt: Date.now(),
  };
  try {
    sessionStorage.setItem(PENDING_DOWNLOADS_KEY, JSON.stringify(pending));
  } catch (error) {
    console.error("Kunne ikke huske datasett til etter innlogging", error);
  }
}

/** Henter og fjerner det som venter, så det bare brukes én gang. Gammelt innhold ignoreres. */
export function takePendingDownloads(): PendingDownloads | null {
  try {
    const stored = sessionStorage.getItem(PENDING_DOWNLOADS_KEY);
    if (!stored) return null;
    sessionStorage.removeItem(PENDING_DOWNLOADS_KEY);

    const pending = JSON.parse(stored) as PendingDownloads;
    const isExpired =
      Date.now() - pending.savedAt > PENDING_DOWNLOADS_MAX_AGE_MS;
    return isExpired ? null : pending;
  } catch {
    return null;
  }
}
