"use client";

import {
  Alert,
  Button,
  Field,
  Heading,
  Input,
  Label,
  Paragraph,
  ValidationMessage,
} from "@kv-designsystem/react";
import { ArrowRightIcon, TrashIcon } from "@navikt/aksel-icons";
import { useRouter } from "next/navigation";
import { type SubmitEventHandler, useEffect, useRef, useState } from "react";
import { clearDownloads } from "@/app/_components/addToDownloads/downloadStorage";
import { useSelectedDownloadUuids } from "@/app/_components/addToDownloads/useDownloads";
import { MultiSuggestion } from "@/app/[lang]/nedlasting/_components/MultiSuggestion";
import {
  appendBulkAreaBlocks,
  filterAreaBlockForProduct,
} from "@/app/[lang]/nedlasting/_utils/bulkSelection";
import {
  createDownloadOrderItems,
  type DownloadCard,
  type DownloadSelection,
  EMPTY_DOWNLOAD_SELECTION,
  getMissingDownloadSelectionFields,
} from "@/app/[lang]/nedlasting/_utils/downloadUtils";
import { useAuthInfo } from "@/components/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog/ConfirmDialog";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { intlLocale, localizedPath } from "@/lib/i18n";
import { format } from "@/lib/i18n/dictionary";
import {
  type DownloadInsightGroups,
  DownloadOrderEmailSchema,
  type RegisterCodeListValue,
} from "@/lib/schemas/download";
import { LOCATIONS, trackClick, trackEvent } from "@/posthog/posthog";
import { useDownloadCards } from "../_hooks/useDownloadCards";
import { useDownloadOptionsForCards } from "../_hooks/useDownloadOptionsForCards";
import { useDownloadOrder } from "../_hooks/useDownloadOrder";
import { usePersistedDownloadSelections } from "../_hooks/usePersistedDownloadSelections";
import { usePersistedOrderInfo } from "../_hooks/usePersistedOrderInfo";
import { DownloadOrderSummary } from "./DownloadOrderSummary";
import styles from "./DownloadPageContent.module.css";
import { DownloadSelectionList } from "./DownloadSelectionList";
import { type DownloadStep, DownloadStepper } from "./DownloadStepper";
import { OverwriteConfirmDialog } from "./OverwriteConfirmDialog";
import { RequiredTag } from "./RequiredTag";
import { SingleSuggestion } from "./SingleSuggestion";

type DownloadPageContentClientProps = {
  insightGroups: DownloadInsightGroups;
};

export function DownloadPageContentClient({
  insightGroups,
}: DownloadPageContentClientProps) {
  const locale = useLocale();
  const t = useDictionary().downloadPage;
  const authState = useAuthInfo();
  const selectedDownloadUuids = useSelectedDownloadUuids();
  const [hasHydrated, setHasHydrated] = useState(false);
  useEffect(() => {
    setHasHydrated(true);
  }, []);
  const { cards, isLoading, hasLoadError } = useDownloadCards(
    selectedDownloadUuids,
  );
  const optionsByUuid = useDownloadOptionsForCards(
    cards.map((card) => card.uuid),
  );
  const { isOrdering, orderError, orderResult, submitOrder, resetOrder } =
    useDownloadOrder();

  const [selections, setSelections] = usePersistedDownloadSelections();
  const { usageGroup, setUsageGroup, usagePurpose, setUsagePurpose } =
    usePersistedOrderInfo();
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<DownloadStep>("bestilling");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);

  // Bytte av steg er ikke en navigering, så nettleseren beholder scrollposisjonen.
  // Vi scroller til toppen og flytter fokus til overskriften, slik at det oppleves
  // som en ny side, også for skjermlesere.
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  // Hvis brukeren har lagt nye datasett i kurven mens vi fortsatt viser
  // oppsummeringen fra forrige bestilling (f.eks. etter å ha navigert bort
  // og tilbake uten full sidelasting), gå tilbake til bestillingssteget.
  useEffect(() => {
    if (step === "last-ned" && selectedDownloadUuids.length > 0) {
      setStep("bestilling");
      resetOrder();
    }
  }, [step, selectedDownloadUuids, resetOrder]);

  const [orderedCards, setOrderedCards] = useState<DownloadCard[]>([]);
  const [orderEmailProvided, setOrderEmailProvided] = useState(false);
  const [pendingBulkSelection, setPendingBulkSelection] =
    useState<DownloadSelection | null>(null);
  const [showRemoveAllConfirm, setShowRemoveAllConfirm] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const router = useRouter();

  function handleSelectionChange(uuid: string, selection: DownloadSelection) {
    setSelections((current) => ({ ...current, [uuid]: selection }));
  }

  function applyBulkSelection(
    bulkSelection: DownloadSelection,
    mode: "overwrite" | "append",
  ) {
    setSelections((current) => {
      const next = { ...current };
      for (const card of cards) {
        const options = optionsByUuid[card.uuid]?.options ?? null;
        const filteredBlocks = bulkSelection.areaBlocks.map((block) =>
          filterAreaBlockForProduct(options, block),
        );
        const existing = current[card.uuid] ?? EMPTY_DOWNLOAD_SELECTION;
        next[card.uuid] =
          mode === "overwrite"
            ? { areaBlocks: filteredBlocks }
            : {
                areaBlocks: appendBulkAreaBlocks(
                  existing.areaBlocks,
                  filteredBlocks,
                ),
              };
      }
      return next;
    });
  }

  function hasExistingManualSelections() {
    return cards.some((card) => {
      const existing = selections[card.uuid];
      return (
        existing?.areaBlocks.some(
          (block) =>
            block.areaCode !== null ||
            block.polygon !== null ||
            block.gridCellCodes.length > 0,
        ) ?? false
      );
    });
  }

  function handleApplyToAll(bulkSelection: DownloadSelection) {
    if (hasExistingManualSelections()) {
      setPendingBulkSelection(bulkSelection);
      return;
    }

    applyBulkSelection(bulkSelection, "overwrite");
  }

  function handleConfirmOverwrite() {
    if (pendingBulkSelection) {
      applyBulkSelection(pendingBulkSelection, "overwrite");
    }
    setPendingBulkSelection(null);
  }

  function handleAppendOverwrite() {
    if (pendingBulkSelection) {
      applyBulkSelection(pendingBulkSelection, "append");
    }
    setPendingBulkSelection(null);
  }

  function handleCancelOverwrite() {
    setPendingBulkSelection(null);
  }

  useEffect(() => {
    if (selectedDownloadUuids.length === 0) return;

    const selectedUuids = new Set(selectedDownloadUuids);

    setSelections((current) => {
      const stillRelevant = Object.entries(current).filter(([uuid]) =>
        selectedUuids.has(uuid),
      );

      return stillRelevant.length === Object.keys(current).length
        ? current
        : Object.fromEntries(stillRelevant);
    });
  }, [selectedDownloadUuids, setSelections]);

  const downloadableProducts = cards.flatMap((card) => {
    const selection = selections[card.uuid] ?? EMPTY_DOWNLOAD_SELECTION;
    const options = optionsByUuid[card.uuid]?.options ?? null;
    return createDownloadOrderItems(card.uuid, options, selection);
  });

  const productsWithMissingFields = cards.flatMap((card) => {
    const selection = selections[card.uuid] ?? EMPTY_DOWNLOAD_SELECTION;
    const missingFields = getMissingDownloadSelectionFields(selection);

    return missingFields.length > 0 ? [{ ...card, missingFields }] : [];
  });

  const hasOnlyOpenDatasets = cards.every(
    (card) => card.accessState === "open",
  );

  const hasPolygonSelection = cards.some((card) => {
    const selection = selections[card.uuid] ?? EMPTY_DOWNLOAD_SELECTION;
    return selection.areaBlocks.some((block) => block.polygon !== null);
  });

  const requiresEmail =
    hasPolygonSelection ||
    cards.some(
      (card) => optionsByUuid[card.uuid]?.options?.deliveryNotificationByEmail,
    );

  const isValidEmail = DownloadOrderEmailSchema.safeParse(email.trim()).success;

  function sortedInsightOptions(values: RegisterCodeListValue[]) {
    return [...values].sort((a, b) =>
      a.label.localeCompare(b.label, intlLocale(locale)),
    );
  }

  const userGroupOptions = sortedInsightOptions(insightGroups.brukergrupper);
  const purposeOptions = sortedInsightOptions(insightGroups.formal);
  // Lagrede valg kan være utdaterte, f.eks. norske etiketter fra før
  // kodeverdier ble brukt, så bare gyldige koder tas med
  const validUsageGroup = userGroupOptions.some(
    (option) => option.value === usageGroup,
  )
    ? usageGroup
    : "";
  const validUsagePurpose = usagePurpose.filter((purpose) =>
    purposeOptions.some((option) => option.value === purpose),
  );

  const canOrder =
    cards.length > 0 &&
    cards.length === selectedDownloadUuids.length &&
    productsWithMissingFields.length === 0 &&
    validUsageGroup !== "" &&
    validUsagePurpose.length > 0 &&
    (!requiresEmail || isValidEmail) &&
    (authState.status === "anonymous" ||
      authState.status === "authenticated" ||
      (authState.status === "error" && hasOnlyOpenDatasets)) &&
    !isOrdering;

  const hasInsightGroupOptions =
    insightGroups.brukergrupper.length > 0 && insightGroups.formal.length > 0;

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    trackClick("download-order", LOCATIONS.DownloadPage, { canOrder });
    if (!canOrder) {
      return;
    }

    void submitOrder(
      {
        email: requiresEmail && email.trim() ? email.trim() : undefined,
        usageGroup: validUsageGroup,
        items: downloadableProducts.map((item) => ({
          ...item,
          usagePurpose: validUsagePurpose,
        })),
      },
      authState.status === "authenticated" ? authState.provider : null,
    ).then((result) => {
      if (!result) return;
      if (result.orders.every((order) => order.status === "failed")) return;

      const files = result.orders.flatMap((order) =>
        order.status === "ordered" ? order.files : [],
      );
      const datasetCount = new Set(
        downloadableProducts.map((item) => item.uuid),
      ).size;

      trackEvent("download-order-completed", {
        location: LOCATIONS.DownloadPage,
        datasetCount,
        totalFileCount: files.length,
        readyFileCount: files.filter(
          (file) => file.status === "ReadyForDownload",
        ).length,
        projectionNames: [
          ...new Set(
            files.flatMap((file) =>
              file.projectionName === null ? [] : [file.projectionName],
            ),
          ),
        ],
        areaNames: [
          ...new Set(
            files.flatMap((file) =>
              file.areaName === null ? [] : [file.areaName],
            ),
          ),
        ],
        formats: [
          ...new Set(
            files.flatMap((file) =>
              file.format === null ? [] : [file.format],
            ),
          ),
        ],
      });

      clearDownloads();
      setSelections({});
      setStep("last-ned");
      setOrderedCards(cards);
      setOrderEmailProvided(requiresEmail && Boolean(email.trim()));
    });
  };

  const hasProcessingFiles = Boolean(
    orderResult?.orders.some(
      (order) =>
        order.status === "ordered" &&
        order.files.some(
          (file) =>
            file.status !== "ReadyForDownload" && file.status !== "Failed",
        ),
    ),
  );

  // Kurven tømmes når bestillingen delvis lykkes, så på nedlastingssteget
  // må navnene hentes fra det som ble bestilt
  const cardsInOrder = step === "last-ned" ? orderedCards : cards;
  const failedOrderMessages =
    orderResult?.orders
      .filter((order) => order.status === "failed")
      .map((order) => (
        <Paragraph
          key={`failed-${order.metadataUuids.join("-")}`}
          aria-live="polite"
        >
          {format(t.orderErrors.failedOrder, {
            titles: order.metadataUuids
              .map(
                (uuid) =>
                  cardsInOrder.find((card) => card.uuid === uuid)?.title ??
                  uuid,
              )
              .join(", "),
            message: t.orderErrors[order.failureCode ?? "generic"],
          })}
        </Paragraph>
      )) ?? [];

  return (
    <>
      <Heading data-size={"lg"} level={1} ref={headingRef} tabIndex={-1}>
        {format(t.heading, {
          step: step === "bestilling" ? t.steps.order : t.steps.download,
        })}
      </Heading>
      <DownloadStepper step={step} />
      <OverwriteConfirmDialog
        open={pendingBulkSelection !== null}
        onConfirmAction={handleConfirmOverwrite}
        onAppendAction={handleAppendOverwrite}
        onCancelAction={handleCancelOverwrite}
      />
      <ConfirmDialog
        open={showRemoveAllConfirm}
        heading={t.removeAllDialog.heading}
        description={t.removeAllDialog.description}
        confirmLabel={t.removeAllDialog.confirm}
        onConfirmAction={() => {
          clearDownloads();
          setSelections({});
          setStep("bestilling");
          setShowRemoveAllConfirm(false);
        }}
        onCancelAction={() => setShowRemoveAllConfirm(false)}
      />
      <ConfirmDialog
        open={showFinishConfirm}
        heading={t.finishDialog.heading}
        description={t.finishDialog.description}
        confirmLabel={t.finishDialog.confirm}
        onConfirmAction={() => {
          // Siden beholder tilstanden når man navigerer bort og tilbake
          // (cacheComponents), så den må nullstilles før vi går
          setShowFinishConfirm(false);
          setStep("bestilling");
          resetOrder();
          router.push(localizedPath(locale, "/"));
        }}
        onCancelAction={() => setShowFinishConfirm(false)}
      />

      {step === "bestilling" ? (
        <>
          <DownloadSelectionList
            selectedDownloadCount={selectedDownloadUuids.length}
            hasHydrated={hasHydrated}
            cards={cards}
            isLoading={isLoading}
            hasLoadError={hasLoadError}
            optionsByUuid={optionsByUuid}
            selections={selections}
            productsWithMissingFields={productsWithMissingFields}
            onSelectionChange={handleSelectionChange}
            onApplyToAll={handleApplyToAll}
            isOrdering={isOrdering}
          />
          {selectedDownloadUuids.length > 0 ? (
            <section className={styles.orderSectionWrapper}>
              <section className={styles.orderSection}>
                <Heading level={2} data-size={"sm"}>
                  {t.order.heading}
                </Heading>
                <div className={styles.infoRow}>
                  <ValidationMessage data-color="info">
                    {t.order.info}
                  </ValidationMessage>
                </div>
                <form onSubmit={handleSubmit}>
                  <div className={styles.userInputs}>
                    <Field>
                      <Label>
                        {t.order.userGroup}
                        <RequiredTag hidden={validUsageGroup !== ""} />
                      </Label>
                      <SingleSuggestion
                        selectedValue={validUsageGroup || null}
                        onChangeAction={(value) => setUsageGroup(value ?? "")}
                        options={userGroupOptions}
                        placeholder={t.order.userGroupPlaceholder}
                        isOrdering={isOrdering}
                      />
                    </Field>
                    <Field>
                      <Label>
                        {t.order.purpose}
                        <RequiredTag hidden={validUsagePurpose.length > 0} />
                      </Label>
                      <MultiSuggestion
                        selectedValues={validUsagePurpose}
                        onChangeAction={setUsagePurpose}
                        options={purposeOptions}
                        placeholder={t.order.purposePlaceholder}
                        isOrdering={isOrdering}
                      />
                    </Field>
                  </div>

                  {requiresEmail ? (
                    <div className={styles.userInputs}>
                      <Field>
                        <Label>
                          {t.order.email}
                          <RequiredTag hidden={isValidEmail} />
                        </Label>
                        <Field.Description>
                          {cards.length > 1
                            ? t.order.emailDescription.other
                            : t.order.emailDescription.one}
                        </Field.Description>
                        <Input
                          type="email"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          disabled={isOrdering}
                          placeholder={t.order.emailPlaceholder}
                        />
                      </Field>
                      <div aria-hidden="true" />
                    </div>
                  ) : null}

                  {!hasInsightGroupOptions ? (
                    <Paragraph aria-live="polite">
                      {t.order.insightGroupsError}
                    </Paragraph>
                  ) : null}

                  <div className={styles.buttonContainer}>
                    <Button
                      type="button"
                      variant="secondary"
                      className={styles.removeAllButton}
                      onClick={() => setShowRemoveAllConfirm(true)}
                      disabled={
                        isOrdering || selectedDownloadUuids.length === 0
                      }
                    >
                      <TrashIcon aria-hidden />
                      {t.order.removeAll}
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={!canOrder}
                    >
                      {!isOrdering && <ArrowRightIcon aria-hidden />}
                      {isOrdering ? t.order.submitting : t.order.submit}
                    </Button>
                  </div>
                </form>

                {orderError ? (
                  <Paragraph aria-live="polite">
                    {t.orderErrors[orderError]}
                  </Paragraph>
                ) : null}
                {failedOrderMessages}
                {authState.status === "error" ? (
                  <Paragraph aria-live="polite">{t.order.authError}</Paragraph>
                ) : null}
              </section>
            </section>
          ) : null}
        </>
      ) : (
        <section className={styles.orderSectionWrapper}>
          <section className={styles.orderSection}>
            {orderResult ? (
              <>
                {failedOrderMessages}
                <DownloadOrderSummary
                  orderResult={orderResult}
                  cards={orderedCards}
                />
              </>
            ) : null}
            {hasProcessingFiles && orderEmailProvided ? (
              <Alert data-color="info" className={styles.processingAlert}>
                {t.summary.emailNotice}
              </Alert>
            ) : null}
            <div className={styles.finishButtonContainer}>
              <Button
                type="button"
                variant="primary"
                onClick={() => setShowFinishConfirm(true)}
              >
                {t.summary.finish}
              </Button>
            </div>
          </section>
        </section>
      )}
    </>
  );
}
