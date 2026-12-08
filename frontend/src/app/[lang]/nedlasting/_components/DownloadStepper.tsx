"use client";

import { Avatar } from "@kv-designsystem/react";
import { CheckmarkIcon } from "@navikt/aksel-icons";
import { useDictionary } from "@/components/I18nProvider";
import styles from "./DownloadStepper.module.css";

export type DownloadStep = "bestilling" | "last-ned";

export function DownloadStepper({ step }: { step: DownloadStep }) {
  const t = useDictionary().downloadPage.steps;
  const STEPS: { key: DownloadStep; label: string }[] = [
    { key: "bestilling", label: t.order },
    { key: "last-ned", label: t.download },
  ];
  const currentIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <ol className={styles.stepper} aria-label={t.label}>
      {STEPS.flatMap((s, index) => {
        const status =
          index < currentIndex
            ? "completed"
            : index === currentIndex
              ? "active"
              : "upcoming";

        const stepItem = (
          <li
            key={s.key}
            className={styles.step}
            data-status={status}
            aria-current={status === "active" ? "step" : undefined}
          >
            <Avatar className={styles.circle} data-size="sm" aria-hidden="true">
              {status === "completed" ? <CheckmarkIcon /> : String(index + 1)}
            </Avatar>
            <span className={styles.label}>{s.label}</span>
          </li>
        );

        if (index === STEPS.length - 1) return [stepItem];

        return [
          stepItem,
          <li
            key={`${s.key}-connector`}
            className={styles.connector}
            aria-hidden="true"
          />,
        ];
      })}
    </ol>
  );
}
