"use client";

import { useDictionary } from "@/components/I18nProvider";
import { FieldTag } from "./FieldTag";

/** Tag ved label for felt der bare ett valg er mulig, og det er valgt automatisk. */
export function SingleOptionTag() {
  const t = useDictionary().downloadPage;
  return <FieldTag color="info">{t.singleOption}</FieldTag>;
}
