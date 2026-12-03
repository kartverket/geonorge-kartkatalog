"use client";

import { Button } from "@kv-designsystem/react";
import { PlusIcon } from "@navikt/aksel-icons";
import { useDictionary } from "@/components/I18nProvider";
import type { DownloadOptions } from "@/lib/schemas/download";
import { AreaBlockFields } from "./AreaBlockFields";
import styles from "./DownloadOptionsForm.module.css";
import {
  addAreaBlock,
  canAddAreaBlock,
  type DownloadSelection,
  removeAreaBlock,
  resolveAreaBlockAvailability,
  selectAreaBlockArea,
  selectAreaBlockFormats,
  selectAreaBlockGridCells,
  selectAreaBlockPolygon,
  selectAreaBlockProjections,
} from "./downloadUtils";

type DownloadOptionsFormProps = {
  isLoading: boolean;
  isOrdering?: boolean;
  options: DownloadOptions | null;
  selection: DownloadSelection;
  onSelectionChangeAction: (selection: DownloadSelection) => void;
};

export function DownloadOptionsForm({
  isLoading,
  isOrdering = false,
  options,
  selection,
  onSelectionChangeAction,
}: DownloadOptionsFormProps) {
  const t = useDictionary().downloadPage.options;
  if (isLoading) return <p>{t.loading}</p>;

  if (!options) return <p>{t.error}</p>;

  return (
    <div className={styles.areaBlocks}>
      {selection.areaBlocks.map((block, blockIndex) => {
        const excludedAreaCodes = selection.areaBlocks
          .filter((_, index) => index !== blockIndex)
          .flatMap((otherBlock) => [
            ...(otherBlock.areaCode ? [otherBlock.areaCode] : []),
            ...otherBlock.gridCellCodes,
          ]);
        const availability = resolveAreaBlockAvailability(options, block);

        return (
          <AreaBlockFields
            // Blokker har ingen stabil id. Trygt fordi blokker kun legges til
            // bakerst og fjernes via klikk (ingen aktiv input-state som kan
            // havne på feil blokk).
            // biome-ignore lint/suspicious/noArrayIndexKey: se kommentar over
            key={blockIndex}
            block={block}
            availability={availability}
            excludedAreaCodes={excludedAreaCodes}
            isOrdering={isOrdering}
            canRemove={selection.areaBlocks.length > 1}
            onChangeAreaAction={(areaCode) =>
              onSelectionChangeAction(
                selectAreaBlockArea(selection, blockIndex, areaCode),
              )
            }
            onChangePolygonAction={(polygon) =>
              onSelectionChangeAction(
                selectAreaBlockPolygon(selection, blockIndex, polygon),
              )
            }
            onChangeGridCellsAction={(gridCellCodes) =>
              onSelectionChangeAction(
                selectAreaBlockGridCells(
                  selection,
                  blockIndex,
                  gridCellCodes,
                  options,
                ),
              )
            }
            onChangeProjectionsAction={(projectionCodes) =>
              onSelectionChangeAction(
                selectAreaBlockProjections(
                  selection,
                  blockIndex,
                  projectionCodes,
                ),
              )
            }
            onChangeFormatsAction={(formatNames) =>
              onSelectionChangeAction(
                selectAreaBlockFormats(selection, blockIndex, formatNames),
              )
            }
            onRemoveAction={() =>
              onSelectionChangeAction(removeAreaBlock(selection, blockIndex))
            }
          />
        );
      })}
      {canAddAreaBlock([options], selection) ? (
        <div data-color="accent" className={styles.addAreaBlockButton}>
          <Button
            type="button"
            variant="tertiary"
            onClick={() => onSelectionChangeAction(addAreaBlock(selection))}
          >
            <PlusIcon aria-hidden />
            {t.addArea}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
