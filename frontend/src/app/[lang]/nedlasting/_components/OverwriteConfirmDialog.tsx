"use client";

import { Button, Dialog, Heading, Paragraph } from "@kv-designsystem/react";
import { useDictionary } from "@/components/I18nProvider";
import styles from "./OverwriteConfirmDialog.module.css";

type OverwriteConfirmDialogProps = {
  open: boolean;
  onConfirmAction: () => void;
  onAppendAction: () => void;
  onCancelAction: () => void;
};

export function OverwriteConfirmDialog({
  open,
  onConfirmAction,
  onAppendAction,
  onCancelAction,
}: OverwriteConfirmDialogProps) {
  const t = useDictionary().downloadPage.overwriteDialog;
  return (
    <Dialog open={open} onClose={onCancelAction}>
      <Dialog.Block>
        <Heading level={2} data-size="xs">
          {t.heading}
        </Heading>
      </Dialog.Block>
      <Dialog.Block>
        <Paragraph>{t.description}</Paragraph>
      </Dialog.Block>
      <Dialog.Block>
        <div className={styles.buttonRow}>
          <Button type="button" variant="secondary" onClick={onAppendAction}>
            {t.append}
          </Button>
          <Button type="button" variant="primary" onClick={onConfirmAction}>
            {t.overwrite}
          </Button>
        </div>
      </Dialog.Block>
    </Dialog>
  );
}
