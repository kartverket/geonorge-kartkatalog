"use client";

import { ErrorSummary } from "@kv-designsystem/react";
import { useLayoutEffect, useRef } from "react";
import type { MissingDownloadSelectionField } from "@/app/[lang]/nedlasting/downloadUtils";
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
  const dictionary = useDictionary();
  const t = dictionary.downloadPage.missingInput;
  const and = ` ${dictionary.common.and} `;
  // ds-error-summary fokuserer seg selv når den vises, noe som får nettleseren
  // til å scrolle den inn i synsfeltet. Vi nuller ut det hoppet her, siden
  // komponenten ikke har noen måte å skru av selve autofokuseringen på.
  const scrollPositionBeforeMount = useRef(
    typeof window !== "undefined"
      ? { x: window.scrollX, y: window.scrollY }
      : { x: 0, y: 0 },
  );

  useLayoutEffect(() => {
    const { x, y } = scrollPositionBeforeMount.current;
    window.scrollTo(x, y);
  }, []);

  function formatMissingFields(fields: MissingDownloadSelectionField[]) {
    const labels = fields.map((field) => t[field]);

    if (labels.length < 2) return labels[0];
    if (labels.length === 2) return labels.join(and);

    return `${labels.slice(0, -1).join(", ")}${and}${labels.at(-1)}`;
  }
  return (
    <ErrorSummary className={className}>
      <ErrorSummary.Heading>{t.heading}</ErrorSummary.Heading>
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
    </ErrorSummary>
  );
}
