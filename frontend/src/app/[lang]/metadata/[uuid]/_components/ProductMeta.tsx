import { getDictionary } from "@/app/[lang]/dictionaries";
import { MetaField } from "@/app/[lang]/metadata/[uuid]/_components/MetaField";
import styles from "./ProductMeta.module.css";
import { ThemeTags } from "./ThemeTags";

export async function ProductMeta({
  spatialScope,
  representation,
  maintenanceFrequency,
  resolutionScale,
  themes,
  formats,
  fairStatusPercent,
  relevantCategories,
}: {
  spatialScope: string | null;
  representation: string | null;
  maintenanceFrequency: string | null;
  resolutionScale: string | null;
  themes: string[];
  formats: string[];
  fairStatusPercent: number | null;
  relevantCategories: string[];
}) {
  const t = (await getDictionary()).productPage.meta;
  return (
    <dl className={styles.grid}>
      {spatialScope && (
        <MetaField label={t.spatialScope} help={t.spatialScopeHelp}>
          {spatialScope}
        </MetaField>
      )}
      {maintenanceFrequency && (
        <MetaField
          label={t.maintenanceFrequency}
          help={t.maintenanceFrequencyHelp}
        >
          {maintenanceFrequency}
        </MetaField>
      )}
      {representation && (
        <MetaField label={t.representation} help={t.representationHelp}>
          <span className="ds-tag" data-color="info">
            {representation}
          </span>
        </MetaField>
      )}
      {resolutionScale && (
        <MetaField label={t.resolutionScale} help={t.resolutionScaleHelp}>
          {resolutionScale}
        </MetaField>
      )}
      {fairStatusPercent && (
        <MetaField label={t.fairStatus} help={t.fairStatusHelp}>
          {fairStatusPercent != null ? `${fairStatusPercent}%` : "-"}
        </MetaField>
      )}
      {relevantCategories.length > 0 && (
        <MetaField label={t.initiatives} help={t.initiativesHelp}>
          <ThemeTags themes={relevantCategories} data-color="info" />
        </MetaField>
      )}
      {themes.length > 0 && (
        <MetaField label={t.themes}>
          <ThemeTags themes={themes} data-color="info" />
        </MetaField>
      )}
      {formats.length > 0 && (
        <MetaField label={t.formats} help={t.formatsHelp}>
          <div className={styles.tags} data-color="info">
            {formats.map((f) => (
              <span className="ds-tag" key={f}>
                {f}
              </span>
            ))}
          </div>
        </MetaField>
      )}
    </dl>
  );
}
