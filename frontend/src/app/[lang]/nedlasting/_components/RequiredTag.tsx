"use client";

import { useDictionary } from "@/components/I18nProvider";
import { FieldTag } from "./FieldTag";

/** Tag ved label for påkrevde felt. Skjules når feltet er fylt ut, men tar fortsatt plass. */
export function RequiredTag({ hidden }: { hidden: boolean }) {
  const t = useDictionary().downloadPage;
  return (
    <FieldTag color="warning" hidden={hidden}>
      {t.required}
    </FieldTag>
  );
}
