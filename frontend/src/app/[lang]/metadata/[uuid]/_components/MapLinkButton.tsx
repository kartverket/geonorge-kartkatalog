import { EarthIcon } from "@navikt/aksel-icons";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { basePath } from "@/lib/basePath";
import { localizedPath } from "@/lib/i18n";
import { TrackedActionLinkButton } from "./TrackedActionLinkButton";

export const MapLinkButton = async ({
  shouldShowCoverageMap,
  uuid,
}: {
  shouldShowCoverageMap: boolean;
  uuid: string;
}) => {
  if (!shouldShowCoverageMap) return null;
  const [locale, dictionary] = await Promise.all([
    getLocale(),
    getDictionary(),
  ]);

  return (
    <TrackedActionLinkButton
      eventName="show-coverage-map"
      properties={{ uuid }}
      href={`${basePath}${localizedPath(locale, `/metadata/${uuid}/dekningskart`)}`}
      target="_self"
      icon={<EarthIcon aria-hidden />}
      title={dictionary.productPage.actions.coverageMap}
    />
  );
};
