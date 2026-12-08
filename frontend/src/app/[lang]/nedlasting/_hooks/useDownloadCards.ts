import { useEffect, useState } from "react";
import { useLocale } from "@/components/I18nProvider";
import { bffPath } from "@/lib/basePath";
import { parseProductMetadata } from "@/lib/schemas/product";
import type { DownloadCard } from "../_utils/downloadUtils";

type StoredDownloadMetadata = {
  accessIsOpendata?: unknown;
  accessIsRestricted?: unknown;
  distributionUrl?: unknown;
  name?: unknown;
  organizationName?: unknown;
};

type CompleteStoredDownloadMetadata = {
  accessIsOpendata: boolean;
  accessIsRestricted: boolean;
  distributionUrl: string;
  name: string;
  organizationName: string | null;
};

function readStoredDownloadMetadata(
  uuid: string,
): StoredDownloadMetadata | null {
  try {
    const item: unknown = JSON.parse(
      localStorage.getItem(`${uuid}.metadata`) || "null",
    );
    return item !== null && typeof item === "object"
      ? (item as StoredDownloadMetadata)
      : null;
  } catch {
    return null;
  }
}

function hasCardMetadata(
  item: StoredDownloadMetadata | null,
): item is CompleteStoredDownloadMetadata {
  return (
    typeof item?.name === "string" &&
    typeof item.distributionUrl === "string" &&
    typeof item.accessIsOpendata === "boolean" &&
    typeof item.accessIsRestricted === "boolean" &&
    (typeof item.organizationName === "string" ||
      item.organizationName === null)
  );
}

function toDownloadCard(
  uuid: string,
  metadata: unknown,
  distributionUrl: string,
): DownloadCard | null {
  if (!distributionUrl) return null;

  const product = parseProductMetadata(metadata);
  return {
    uuid,
    title: product.title,
    organization: product.organization,
    hierarchyLevel: product.hierarchyLevel,
    distributionUrl,
    accessState: product.accessState,
  };
}

function toDownloadCardFromStored(
  uuid: string,
  item: CompleteStoredDownloadMetadata,
): DownloadCard {
  return {
    uuid,
    title: item.name,
    organization: item.organizationName,
    hierarchyLevel: "dataset",
    distributionUrl: item.distributionUrl,
    accessState: item.accessIsOpendata
      ? "open"
      : item.accessIsRestricted
        ? "restricted"
        : null,
  };
}

export function useDownloadCards(selectedDownloadUuids: string[]) {
  const locale = useLocale();
  const [cards, setCards] = useState<DownloadCard[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    if (selectedDownloadUuids.length === 0) {
      setCards([]);
      setHasLoadError(false);
      setIsLoading(false);
      return () => controller.abort();
    }

    async function loadCards() {
      setIsLoading(true);
      setHasLoadError(false);

      const results = await Promise.all(
        selectedDownloadUuids.map(async (uuid) => {
          const savedItem = readStoredDownloadMetadata(uuid);
          if (hasCardMetadata(savedItem)) {
            return {
              card: toDownloadCardFromStored(uuid, savedItem),
              failed: false,
            };
          }

          try {
            const response = await fetch(
              `${bffPath}/metadata/${encodeURIComponent(uuid)}?lang=${locale}`,
              { signal: controller.signal, cache: "no-store" },
            );
            if (!response.ok) return { card: null, failed: true };

            const card = toDownloadCard(
              uuid,
              await response.json(),
              typeof savedItem?.distributionUrl === "string"
                ? savedItem.distributionUrl
                : "",
            );

            return {
              card,
              failed: card === null,
            };
          } catch {
            return { card: null, failed: !controller.signal.aborted };
          }
        }),
      );

      if (!controller.signal.aborted) {
        setCards(
          results
            .map((result) => result.card)
            .filter((card): card is DownloadCard => card !== null),
        );
        setHasLoadError(results.some((result) => result.failed));
        setIsLoading(false);
      }
    }

    void loadCards();
    return () => controller.abort();
  }, [selectedDownloadUuids, locale]);

  return { cards, isLoading, hasLoadError };
}
