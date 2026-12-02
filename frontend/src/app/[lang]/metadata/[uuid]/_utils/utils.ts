import { intlLocale, type Locale } from "@/lib/i18n";
import type { Alerts } from "@/lib/schemas/alerts";

type NonEmptyValue<T> = Exclude<T, "" | null | undefined>;

const hasNonEmptyValue = <T>(value: T): value is NonEmptyValue<T> =>
  value != null && value !== "";

export const getUniqueItemsFromListByKey = <
  T extends Record<string, unknown>,
  K extends keyof T,
>(
  list: T[],
  field: K,
): NonEmptyValue<T[K]>[] => {
  return [
    ...new Set(
      list.flatMap((item) => {
        const value = item[field];
        return hasNonEmptyValue(value) ? [value] : [];
      }),
    ),
  ];
};

export const formatDate = (locale: Locale, s?: string | null) =>
  s
    ? new Date(s).toLocaleDateString(intlLocale(locale), { dateStyle: "long" })
    : "-";

export const formatDateNumeric = (locale: Locale, s?: string | null) =>
  s
    ? new Date(s).toLocaleDateString(intlLocale(locale), {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : null;

export const getRelevantAlerts = (alerts: Alerts | null): Alerts => {
  return (
    alerts?.filter((alert) => {
      if (!alert?.effectiveDate || !alert?.alertDate) return false;

      const lengthInDays = 30; // fra gammel frontend
      const alertDate = new Date(alert.alertDate);
      const effectiveDate = new Date(alert.effectiveDate);

      if (
        Number.isNaN(alertDate.getTime()) ||
        Number.isNaN(effectiveDate.getTime())
      ) {
        return false;
      }

      const currentDate = new Date();
      const visibleUntil = new Date(effectiveDate);
      visibleUntil.setDate(visibleUntil.getDate() + lengthInDays);

      return currentDate >= alertDate && currentDate <= visibleUntil;
    }) ?? []
  );
};

export function unwrapSettled<T>(
  result: PromiseSettledResult<T>,
  errorMessage: string,
  fallback: T,
): T {
  if (result.status === "rejected") {
    console.error(errorMessage, result.reason);
    return fallback;
  }
  return result.value;
}
