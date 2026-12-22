"use client";

import { Button, Heading, List, Paragraph } from "@kv-designsystem/react";
import { TrashIcon } from "@navikt/aksel-icons";
import { useDictionary } from "@/components/I18nProvider";
import { format } from "@/lib/i18n/dictionary";
import {
  type DownloadCard,
  type DownloadOptionsByUuid,
  type DownloadSelection,
  EMPTY_DOWNLOAD_SELECTION,
  type MissingDownloadSelectionField,
} from "../_utils/downloadUtils";
import { BulkDownloadSelectionForm } from "./BulkDownloadSelectionForm";
import { DownloadSelectionCard } from "./DownloadSelectionCard";
import styles from "./DownloadSelectionList.module.css";
import { MissingInputSummary } from "./MissingInputSummary";

type DownloadSelectionListProps = {
  selectedDownloadCount: number;
  hasHydrated: boolean;
  cards: DownloadCard[];
  isLoading: boolean;
  hasLoadError: boolean;
  optionsByUuid: DownloadOptionsByUuid;
  selections: Record<string, DownloadSelection>;
  productsWithMissingFields: {
    uuid: string;
    title: string;
    missingFields: MissingDownloadSelectionField[];
  }[];
  onSelectionChange: (uuid: string, selection: DownloadSelection) => void;
  onApplyToAll: (bulkSelection: DownloadSelection) => void;
  onRemoveAll: () => void;
  isOrdering?: boolean;
};

export function DownloadSelectionList({
  selectedDownloadCount,
  hasHydrated,
  cards,
  isLoading,
  hasLoadError,
  optionsByUuid,
  selections,
  productsWithMissingFields,
  onSelectionChange,
  onApplyToAll,
  onRemoveAll,
  isOrdering = false,
}: DownloadSelectionListProps) {
  const t = useDictionary().downloadPage;
  const optionsList = cards.map(
    (card) => optionsByUuid[card.uuid]?.options ?? null,
  );
  const isLoadingBulkOptions = cards.some(
    (card) => optionsByUuid[card.uuid]?.isLoading ?? true,
  );

  const showBulkSelection = cards.length > 1;

  return (
    <div className={styles.pageInner}>
      {selectedDownloadCount > 0 ? (
        <div className={styles.infoSection}>
          <Heading level={2} data-size={"xs"}>
            {t.instructions.heading}
          </Heading>
          <List.Unordered>
            <List.Item>
              {t.instructions.chooseOptions}
              {showBulkSelection ? ` ${t.instructions.bulkAutoFill}` : null}
            </List.Item>
            {showBulkSelection ? (
              <List.Item>{t.instructions.bulkManual}</List.Item>
            ) : null}
          </List.Unordered>
        </div>
      ) : null}
      {!hasHydrated || isLoading ? (
        <Paragraph aria-live="polite">{t.list.loading}</Paragraph>
      ) : selectedDownloadCount === 0 ? (
        <Paragraph>{t.list.empty}</Paragraph>
      ) : (
        <>
          {hasLoadError ? (
            <Paragraph aria-live="polite">{t.list.loadError}</Paragraph>
          ) : null}

          {showBulkSelection ? (
            <BulkDownloadSelectionForm
              optionsList={optionsList}
              isLoading={isLoadingBulkOptions}
              onApplyToAllAction={onApplyToAll}
              isOrdering={isOrdering}
            />
          ) : null}

          <div className={styles.selectedDatasetsHeader}>
            <Heading level={2} data-size={"sm"}>
              {format(t.list.selectedHeading, { count: selectedDownloadCount })}
            </Heading>
            <Button
              type="button"
              variant="secondary"
              data-color="danger"
              data-size="sm"
              onClick={onRemoveAll}
              disabled={isOrdering}
            >
              <TrashIcon aria-hidden />
              {t.order.removeAll}
            </Button>
          </div>
          <div className={styles.results}>
            {cards.map((card, index) => (
              <DownloadSelectionCard
                key={card.uuid}
                {...card}
                options={optionsByUuid[card.uuid]?.options ?? null}
                isLoadingOptions={optionsByUuid[card.uuid]?.isLoading ?? true}
                selection={selections[card.uuid] ?? EMPTY_DOWNLOAD_SELECTION}
                onSelectionChangeAction={onSelectionChange}
                isOrdering={isOrdering}
                defaultExpanded={index === 0}
              />
            ))}
          </div>

          {productsWithMissingFields.length > 0 ? (
            <MissingInputSummary
              productsWithMissingFields={productsWithMissingFields}
              className={styles.missingSummary}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
