"use client";

import { useEffect, useState } from "react";
import { findDeniedUuids } from "@/app/_components/addToDownloads/downloadAccess";
import { addItemsToDownloads } from "@/app/_components/addToDownloads/downloadStorage";
import {
  peekPendingReturnUrl,
  takePendingDownloads,
} from "@/app/_components/addToDownloads/pendingDownloads";
import { useAuthInfo } from "@/components/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog/ConfirmDialog";
import { useDictionary } from "@/components/I18nProvider";

/**
 * Fullfører «Logg inn og legg til». Innloggingen sender til forsiden, så brukeren sendes
 * først tilbake til siden de var på. Der sjekkes tilgangen: datasett med tilgang legges i
 * kurven, og brukeren får beskjed om dem de mangler rolle for.
 */
export function PendingDownloadsAfterLogin() {
  const authState = useAuthInfo();
  const t = useDictionary();
  const [showNoAccessDialog, setShowNoAccessDialog] = useState(false);
  const authStatus = authState.status;
  const provider =
    authState.status === "authenticated" ? authState.provider : null;

  useEffect(() => {
    if (authStatus === "loading" || authStatus === "error") return;

    // Tilbake til riktig side før noe legges til, så dialogen ikke forsvinner
    // ved omdirigeringen. Det som venter, tas når brukeren er tilbake.
    const returnUrl = peekPendingReturnUrl();
    const currentUrl = window.location.pathname + window.location.search;
    if (provider && returnUrl && returnUrl !== currentUrl) {
      window.location.replace(returnUrl);
      return;
    }

    const pending = takePendingDownloads();
    // Avbrutt innlogging: glem det som ventet
    if (!pending || !provider) return;

    findDeniedUuids(pending.items, provider).then((deniedUuids) => {
      const allowedItems = pending.items.filter(
        (item) => !deniedUuids.has(item.uuid),
      );
      if (allowedItems.length > 0) addItemsToDownloads(allowedItems);
      if (deniedUuids.size > 0) setShowNoAccessDialog(true);
    });
  }, [authStatus, provider]);

  if (!showNoAccessDialog) return null;

  return (
    <ConfirmDialog
      open
      heading={t.addToDownloads.noAccess}
      description={t.addToDownloads.noAccessDescription}
      cancelLabel={t.login.loginCancel}
      onCancelAction={() => setShowNoAccessDialog(false)}
    />
  );
}
