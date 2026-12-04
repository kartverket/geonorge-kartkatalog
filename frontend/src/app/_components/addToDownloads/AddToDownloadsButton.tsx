"use client";

import type { ButtonProps } from "@kv-designsystem/react";
import { Button } from "@kv-designsystem/react";
import { DownloadIcon, TrashIcon } from "@navikt/aksel-icons";
import { type MouseEvent, useState } from "react";
import { createPortal } from "react-dom";
import {
  addItemsToDownloads,
  type DownloadItem,
  removeItemsFromDownloads,
} from "@/app/_components/addToDownloads/downloadStorage";
import { savePendingDownloads } from "@/app/_components/addToDownloads/pendingDownloads";
import { useAreAllItemsSelectedForDownload } from "@/app/_components/addToDownloads/useDownloads";
import { fetchDownloadAccess } from "@/app/_components/addToDownloads/downloadAccess";
import { useAuthInfo } from "@/components/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog/ConfirmDialog";
import { useDictionary } from "@/components/I18nProvider";
import { bffPath } from "@/lib/basePath";
import { type Location, trackClick } from "@/posthog/posthog";

export default function AddToDownloadsButton({
  items,
  trackingItem,
  className,
  variant,
  size,
  location,
  addLabel,
  removeLabel,
  preventAccordionToggle = false,
}: {
  items: DownloadItem[];
  trackingItem?: { uuid: string; name: string };
  className?: string;
  variant?: ButtonProps["variant"];
  size?: "sm" | "md" | "lg";
  location: Location;
  addLabel?: string;
  removeLabel?: string;
  preventAccordionToggle?: boolean;
}) {
  const authState = useAuthInfo();
  const t = useDictionary();
  const { tDownloads, tLogin } = {
    tDownloads: t.addToDownloads,
    tLogin: t.login,
  };
  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [showNoAccessDialog, setShowNoAccessDialog] = useState(false);
  const [isCheckingAccess, setIsCheckingAccess] = useState(false);
  const validItems = items.filter((i) => i.uuid && i.distributionUrl);
  const addableItems = validItems.filter(
    (i) =>
      i.accessType?.toLocaleLowerCase() === "open" ||
      authState.status === "authenticated",
  );
  const isMultiple = validItems.length > 1;
  const resolvedAddLabel =
    addLabel ?? (isMultiple ? tDownloads.addAll : tDownloads.add);
  const resolvedRemoveLabel =
    removeLabel ?? (isMultiple ? tDownloads.removeAll : tDownloads.remove);

  const areAllValidItemsSelected =
    useAreAllItemsSelectedForDownload(validItems);
  const areAllAddableItemsSelected =
    useAreAllItemsSelectedForDownload(addableItems);
  const isRemoving = areAllValidItemsSelected || areAllAddableItemsSelected;

  // Begrensede datasett krever innlogging. Knappen er klikkbar og viser en dialog,
  // så forklaringen når alle, også på touch-skjerm.
  const needsLogin =
    !isRemoving &&
    addableItems.length === 0 &&
    (authState.status === "anonymous" || authState.status === "error");

  if (validItems.length === 0) return null;

  const resolvedTrackingItem = trackingItem ?? validItems[0];

  // Bare Ansattporten-brukere kan sjekkes på forhånd (se checkDownloadAccess).
  // Andre får tilgangsfeilen når de bestiller.
  async function findDeniedUuids(): Promise<Set<string>> {
    if (
      authState.status !== "authenticated" ||
      authState.provider !== "ansattporten"
    ) {
      return new Set();
    }
    const restrictedItems = addableItems.filter(
      (item) => item.accessType?.toLocaleLowerCase() !== "open",
    );
    if (restrictedItems.length === 0) return new Set();

    setIsCheckingAccess(true);
    try {
      const results = await Promise.all(
        restrictedItems.map(
          async (item) =>
            [item.uuid, await fetchDownloadAccess(item.uuid)] as const,
        ),
      );
      return new Set(
        results
          .filter(([, access]) => access === "denied")
          .map(([uuid]) => uuid),
      );
    } finally {
      setIsCheckingAccess(false);
    }
  }

  const handleToggleDownloads = async (
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    if (preventAccordionToggle) {
      event.preventDefault();
      event.stopPropagation();
    }

    if (needsLogin) {
      setShowLoginDialog(true);
      return;
    }

    trackClick(
      isRemoving
        ? isMultiple
          ? "remove-all-from-downloads"
          : "remove-from-downloads"
        : isMultiple
          ? "add-all-to-downloads"
          : "add-to-downloads",
      location,
      {
        itemName: resolvedTrackingItem.name,
        itemUuid: resolvedTrackingItem.uuid,
        numberOfItems: isRemoving ? validItems.length : addableItems.length,
      },
    );

    if (isRemoving) {
      removeItemsFromDownloads(validItems);
      return;
    }

    const deniedUuids = await findDeniedUuids();
    const allowedItems = addableItems.filter(
      (item) => !deniedUuids.has(item.uuid),
    );
    if (allowedItems.length > 0) addItemsToDownloads(allowedItems);
    if (deniedUuids.size > 0) setShowNoAccessDialog(true);
  };

  return (
    <>
      <Button
        variant={variant ?? (isRemoving ? "secondary" : "primary")}
        data-size={size}
        className={className}
        disabled={
          isCheckingAccess ||
          (!needsLogin && !isRemoving && addableItems.length === 0)
        }
        onClick={handleToggleDownloads}
      >
        {isRemoving ? (
          <>
            <TrashIcon aria-hidden />
            {resolvedRemoveLabel}
          </>
        ) : (
          <>
            <DownloadIcon aria-hidden />
            {resolvedAddLabel}
          </>
        )}
      </Button>
      {/* Legges i body, så klikk i dialogen ikke åpner/lukker trekkspillet knappen kan ligge i */}
      {showLoginDialog &&
        createPortal(
          <ConfirmDialog
            open
            heading={tLogin.loginRequired}
            description={tLogin.loginRequiredDescription}
            cancelLabel={tLogin.loginCancel}
            onCancelAction={() => setShowLoginDialog(false)}
            confirmLabel={tLogin.loginRequiredConfirm}
            onConfirmAction={() => {
              savePendingDownloads(validItems);
              window.location.href = `${bffPath}/auth/geoid/login`;
            }}
          />,
          document.body,
        )}
      {showNoAccessDialog &&
        createPortal(
          <ConfirmDialog
            open
            heading={tDownloads.noAccess}
            description={tDownloads.noAccessDescription}
            cancelLabel={tLogin.loginCancel}
            onCancelAction={() => setShowNoAccessDialog(false)}
          />,
          document.body,
        )}
    </>
  );
}
