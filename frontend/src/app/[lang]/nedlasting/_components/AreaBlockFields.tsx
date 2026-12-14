"use client";

import { Button, Field, Label, Paragraph } from "@kv-designsystem/react";
import { XMarkIcon } from "@navikt/aksel-icons";
import { useEffect, useState } from "react";
import { useDictionary } from "@/components/I18nProvider";
import { format } from "@/lib/i18n/dictionary";
import { LOCATIONS, trackClick } from "@/posthog/posthog";
import type { DownloadAreaBlockAvailability } from "../_utils/downloadAvailability";
import {
  type DownloadAreaBlock,
  getAreaSuggestionOptions,
} from "../_utils/downloadUtils";
import { isSupportedGridLayer } from "../_utils/gridLayers";
import styles from "./DownloadOptionsForm.module.css";
import { DrawAreaDialog } from "./DrawAreaDialog";
import { GridSelectDialog } from "./GridSelectDialog";
import { MultiSuggestion } from "./MultiSuggestion";
import { RequiredTag } from "./RequiredTag";
import { SingleOptionTag } from "./SingleOptionTag";
import { SingleSuggestion } from "./SingleSuggestion";

type AreaBlockFieldsProps = {
  block: DownloadAreaBlock;
  availability: DownloadAreaBlockAvailability;
  excludedAreaCodes: string[];
  isOrdering?: boolean;
  canRemove: boolean;
  onChangeAreaAction: (areaCode: string | null) => void;
  onChangePolygonAction: (polygon: string | null) => void;
  onChangeGridCellsAction?: (gridCellCodes: string[]) => void;
  onChangeProjectionsAction: (projectionCodes: string[]) => void;
  onChangeFormatsAction: (formatNames: string[]) => void;
  onRemoveAction: () => void;
};

function isOnlySelected(values: string[], value: string): boolean {
  return values.length === 1 && values[0] === value;
}

export function AreaBlockFields({
  block,
  availability,
  excludedAreaCodes,
  isOrdering = false,
  canRemove,
  onChangeAreaAction,
  onChangePolygonAction,
  onChangeGridCellsAction,
  onChangeProjectionsAction,
  onChangeFormatsAction,
  onRemoveAction,
}: AreaBlockFieldsProps) {
  const { common, downloadPage } = useDictionary();
  const t = downloadPage.areaBlock;
  const areaTypeLabels: Record<string, string> = {
    landsdekkende: t.landsdekkende,
    fylke: t.fylke,
    kommune: t.kommune,
    celle: t.celle,
  };
  const [isDrawingArea, setIsDrawingArea] = useState(false);
  const [isSelectingGrid, setIsSelectingGrid] = useState(false);

  const areaOptions = availability.areaOptions.filter(
    (option) =>
      option.area.code === block.areaCode ||
      block.gridCellCodes.includes(option.area.code) ||
      !excludedAreaCodes.includes(option.area.code),
  );

  const hasArea = Boolean(
    block.areaCode || block.polygon || block.gridCellCodes.length > 0,
  );

  // Finnes det bare ett gyldig valg, velges det automatisk og feltet låses
  const onlyProjectionCode =
    availability.projectionOptions.length === 1
      ? availability.projectionOptions[0].code
      : null;
  const onlyFormatName =
    availability.formatOptions.length === 1
      ? availability.formatOptions[0].name
      : null;

  useEffect(() => {
    if (isOrdering) return;

    // Projeksjon nullstiller formater, så formatet velges først i neste runde
    if (
      onlyProjectionCode !== null &&
      !isOnlySelected(block.projectionCodes, onlyProjectionCode)
    ) {
      onChangeProjectionsAction([onlyProjectionCode]);
    } else if (
      onlyFormatName !== null &&
      block.projectionCodes.length > 0 &&
      !isOnlySelected(block.formatNames, onlyFormatName)
    ) {
      onChangeFormatsAction([onlyFormatName]);
    }
  }, [
    isOrdering,
    onlyProjectionCode,
    onlyFormatName,
    block.projectionCodes,
    block.formatNames,
    onChangeProjectionsAction,
    onChangeFormatsAction,
  ]);

  // Rutenett støttes bare per datasett, ikke i fellesvalg, så feltet for
  // flere ruter vises kun når datasettet har rutenett og en handler er gitt
  const onChangeGridCells = availability.gridSelectionLayer
    ? onChangeGridCellsAction
    : undefined;
  // Kartet kan bare vises når vi har rutenettfilen for laget
  const gridMapLayer =
    onChangeGridCells &&
    availability.gridSelectionLayer &&
    isSupportedGridLayer(availability.gridSelectionLayer)
      ? availability.gridSelectionLayer
      : null;

  return (
    <div className={styles.areaBlock}>
      {canRemove ? (
        <Button
          className={styles.removeBlockButton}
          variant="tertiary"
          data-size="sm"
          aria-label={t.removeArea}
          onClick={onRemoveAction}
        >
          <XMarkIcon aria-hidden />
        </Button>
      ) : null}
      <div className={styles.selectionFields}>
        <Field className={styles.selectionField}>
          <Label>
            {t.area}
            <RequiredTag hidden={hasArea} />
          </Label>
          {block.polygon ? (
            <div className={styles.customAreaSummary}>
              <span>{t.customArea}</span>
              <Button
                type="button"
                variant="tertiary"
                data-size="sm"
                onClick={() => onChangePolygonAction(null)}
              >
                {common.remove}
              </Button>
            </div>
          ) : onChangeGridCells ? (
            <>
              <MultiSuggestion
                selectedValues={block.gridCellCodes}
                onChangeAction={onChangeGridCells}
                options={areaOptions.map((option) => ({
                  label: option.area.name,
                  value: option.area.code,
                }))}
                placeholder={t.gridPlaceholder}
                noOptionsLabel={t.gridNoOptions}
                isOrdering={isOrdering}
              />
              {block.gridCellCodes.length > 0 ? (
                <Paragraph data-size="sm">
                  {format(
                    block.gridCellCodes.length === 1
                      ? t.cellsSelected.one
                      : t.cellsSelected.other,
                    { count: block.gridCellCodes.length },
                  )}
                </Paragraph>
              ) : null}
            </>
          ) : (
            <SingleSuggestion
              selectedValue={block.areaCode}
              onChangeAction={onChangeAreaAction}
              options={getAreaSuggestionOptions(areaOptions, areaTypeLabels)}
              placeholder={t.areaPlaceholder}
              isOrdering={isOrdering}
            />
          )}
          <div className={styles.areaInputButtons}>
            <Button
              type="button"
              variant="secondary"
              data-size="sm"
              disabled={!availability.supportsPolygonSelection && !gridMapLayer}
              onClick={() => {
                trackClick("select-from-map", LOCATIONS.DownloadPage);
                gridMapLayer
                  ? setIsSelectingGrid(true)
                  : setIsDrawingArea(true);
              }}
            >
              {t.selectFromMap}
            </Button>
          </div>
        </Field>
        <Field className={styles.selectionField}>
          <Label>
            {t.projection}
            {onlyProjectionCode !== null ? (
              <SingleOptionTag />
            ) : (
              <RequiredTag hidden={block.projectionCodes.length > 0} />
            )}
          </Label>
          <MultiSuggestion
            selectedValues={block.projectionCodes}
            onChangeAction={onChangeProjectionsAction}
            options={availability.projectionOptions.map((projection) => ({
              label: projection.name,
              value: projection.code,
            }))}
            placeholder={t.projectionPlaceholder}
            noOptionsLabel={t.projectionNoOptions}
            isOrdering={isOrdering}
            disabled={!hasArea || onlyProjectionCode !== null}
          />
        </Field>
        <Field className={styles.selectionField}>
          <Label>
            {t.format}
            {onlyFormatName !== null ? (
              <SingleOptionTag />
            ) : (
              <RequiredTag hidden={block.formatNames.length > 0} />
            )}
          </Label>
          <MultiSuggestion
            selectedValues={block.formatNames}
            onChangeAction={onChangeFormatsAction}
            options={availability.formatOptions.map((format) => ({
              label: format.name,
              value: format.name,
            }))}
            placeholder={t.formatPlaceholder}
            noOptionsLabel={t.formatNoOptions}
            isOrdering={isOrdering}
            disabled={
              block.projectionCodes.length === 0 || onlyFormatName !== null
            }
          />
        </Field>
      </div>
      <DrawAreaDialog
        open={isDrawingArea}
        maxAreaKm2={availability.maxAreaKm2}
        onCloseAction={() => setIsDrawingArea(false)}
        onConfirmAction={(coordinates) => {
          onChangePolygonAction(coordinates);
          setIsDrawingArea(false);
        }}
      />
      {isSelectingGrid && gridMapLayer && onChangeGridCells ? (
        <GridSelectDialog
          layerName={gridMapLayer}
          availableCodes={areaOptions.map((option) => option.area.code)}
          selectedCodes={block.gridCellCodes}
          onCloseAction={() => setIsSelectingGrid(false)}
          onConfirmAction={(codes) => {
            onChangeGridCells(codes);
            setIsSelectingGrid(false);
          }}
        />
      ) : null}
    </div>
  );
}
