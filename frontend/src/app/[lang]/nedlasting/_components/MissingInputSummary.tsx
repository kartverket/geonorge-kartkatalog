"use client";

import { ErrorSummary } from "@kv-designsystem/react";
import { useId } from "react";
import type { MissingDownloadSelectionField } from "@/app/[lang]/nedlasting/_utils/downloadUtils";
import { useDictionary } from "@/components/I18nProvider";
import { format } from "@/lib/i18n/dictionary";

export function MissingInputSummary({
                                      productsWithMissingFields,
                                      className,
                                    }: {
  productsWithMissingFields: {
    uuid: string;
    title: string;
    missingFields: MissingDownloadSelectionField[];
  }[];
  className?: string;
}) {
  const { common, downloadPage } = useDictionary();
  const t = downloadPage.missingInput;
  const and = ` ${common.and} `;
  const headingId = useId();

  function formatMissingFields(fields: MissingDownloadSelectionField[]) {
    const labels = fields.map((field) => t[field]);

    if (labels.length < 2) return labels[0];
    if (labels.length === 2) return labels.join(and);

    return `${labels.slice(0, -1).join(", ")}${and}${labels.at(-1)}`;
  }

  // asChild: en vanlig <section> med designsystemets stil i stedet for
  // ds-error-summary. Web-komponenten fokuserer seg selv når den vises (og
  // igjen etter en animasjon), og da scroller nettleseren ned til den.
  // Oppsummeringen vises mens brukeren fyller ut, ikke etter et innsendingsforsøk,
  // så den skal ikke ta fokus. role og aria-labelledby settes selv, siden det
  // ellers er web-komponenten som gjør det.
  return (
    <ErrorSummary asChild className={className}>
      <section role="group" aria-labelledby={headingId}>
        <ErrorSummary.Heading id={headingId}>{t.heading}</ErrorSummary.Heading>
        <ErrorSummary.List>
          {productsWithMissingFields.map(({ uuid, title, missingFields }) => (
            <ErrorSummary.Item key={uuid}>
              {format(t.item, {
                title,
                fields: formatMissingFields(missingFields) ?? "",
              })}
            </ErrorSummary.Item>
          ))}
        </ErrorSummary.List>
      </section>
    </ErrorSummary>
  );
}
