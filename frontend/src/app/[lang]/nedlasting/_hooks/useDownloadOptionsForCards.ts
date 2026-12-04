"use client";

import { useEffect, useRef, useState } from "react";
import { bffPath } from "@/lib/basePath";
import { parseDownloadOptions } from "@/lib/schemas/download";
import type { DownloadOptionsByUuid } from "../_utils/downloadUtils";

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1500;

function getErrorMessage(body: unknown): string {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }

  return "Ukjent feil fra nedlastingstjenesten.";
}

function buildOptionsUrl(uuid: string): string {
  return `${bffPath}/download/options/${encodeURIComponent(uuid)}`;
}

export function useDownloadOptionsForCards(
  uuids: string[],
): DownloadOptionsByUuid {
  const [optionsByUuid, setOptionsByUuid] = useState<DownloadOptionsByUuid>({});
  const settledKeys = useRef(new Set<string>());
  const attemptsByKey = useRef(new Map<string, number>());
  const uuidsKey = JSON.stringify(uuids);

  useEffect(() => {
    const controller = new AbortController();
    const currentUuids: string[] = JSON.parse(uuidsKey);
    const timeouts: ReturnType<typeof setTimeout>[] = [];

    function fetchOptions(uuid: string) {
      setOptionsByUuid((current) => ({
        ...current,
        [uuid]: { options: null, isLoading: true, error: null },
      }));

      fetch(buildOptionsUrl(uuid), {
        signal: controller.signal,
      })
        .then(async (response) => {
          const body: unknown = await response.json();

          if (!response.ok) {
            throw new Error(getErrorMessage(body));
          }

          const options = parseDownloadOptions(body);
          if (options.areas.length === 0) {
            throw new Error(
              "Ingen tilgjengelige områder for dette datasettet.",
            );
          }

          settledKeys.current.add(uuid);
          attemptsByKey.current.delete(uuid);
          setOptionsByUuid((current) => ({
            ...current,
            [uuid]: { options, isLoading: false, error: null },
          }));
        })
        .catch((cause) => {
          if (controller.signal.aborted) return;

          const attempts = (attemptsByKey.current.get(uuid) ?? 0) + 1;
          attemptsByKey.current.set(uuid, attempts);

          if (attempts < MAX_ATTEMPTS) {
            timeouts.push(
              setTimeout(() => {
                fetchOptions(uuid);
              }, RETRY_DELAY_MS * attempts),
            );
            return;
          }

          console.error("Could not fetch download options", cause);
          settledKeys.current.add(uuid);
          setOptionsByUuid((current) => ({
            ...current,
            [uuid]: {
              options: null,
              isLoading: false,
              error:
                cause instanceof Error
                  ? cause.message
                  : "Ukjent feil fra nedlastingstjenesten.",
            },
          }));
        });
    }

    for (const uuid of currentUuids) {
      if (settledKeys.current.has(uuid)) continue;
      fetchOptions(uuid);
    }

    return () => {
      controller.abort();
      for (const timeout of timeouts) clearTimeout(timeout);
    };
  }, [uuidsKey]);

  return optionsByUuid;
}
