"use client";

import { useDictionary, useLocale } from "@/components/I18nProvider";
import { MarkdownText } from "@/components/MarkdownText/MarkdownText";
import { intlLocale, type Locale } from "@/lib/i18n";
import { format } from "@/lib/i18n/dictionary";
import type { Alerts } from "@/lib/schemas/alerts";
import type { HierarchyLevel } from "@/lib/schemas/common";

type AlertWithDetailsUrl = Alerts[number] & { detailsUrl: string | null };

function formatEffectiveDate(locale: Locale, effectiveDate: string | null) {
  if (!effectiveDate) return null;

  const date = new Date(effectiveDate);
  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleDateString(intlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

export default function ProductAlert({
  alerts,
  hierarchyLevel,
}: {
  alerts: AlertWithDetailsUrl[];
  hierarchyLevel: HierarchyLevel | null;
}) {
  const { productTypes, productPage } = useDictionary();
  const locale = useLocale();
  const t = productPage.alert;
  const alertsWithNotes = alerts.flatMap((alert) => {
    if (!alert.note) return [];

    const parser = new DOMParser();
    const parsedAlertNote = parser.parseFromString(alert.note, "text/html");
    return [
      {
        alert,
        note: parsedAlertNote.body.textContent || alert.note,
        effectiveDate: formatEffectiveDate(locale, alert.effectiveDate),
      },
    ];
  });

  if (alertsWithNotes.length === 0) {
    return null;
  }

  const typeLabel = hierarchyLevel
    ? productTypes[hierarchyLevel]
    : productTypes.default;

  return (
    <div className="ds-alert" data-color="info">
      <h2 className="ds-heading" data-size="xs">
        {alertsWithNotes.length === 1
          ? format(t.headingSingular, { type: typeLabel })
          : format(t.headingPlural, { type: typeLabel })}
      </h2>
      <ul>
        {alertsWithNotes.map(({ alert, note, effectiveDate }, index) => {
          const key = `${alert.systemId ?? alert.alertType ?? "alert"}-${index}`;
          return (
            <li key={key}>
              {alert.alertType}
              {effectiveDate &&
                ` – ${format(t.effectiveFrom, { date: effectiveDate })}`}
              {alert.detailsUrl && (
                <>
                  {" ("}
                  <a href={alert.detailsUrl}>{t.goToAlert}</a>
                  {")"}
                </>
              )}
              <MarkdownText>{note}</MarkdownText>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
