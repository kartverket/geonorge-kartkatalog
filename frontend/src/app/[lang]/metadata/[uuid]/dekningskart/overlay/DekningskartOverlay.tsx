"use client";

import {
  Button,
  Card,
  Checkbox,
  Details,
  Heading,
  Tooltip,
} from "@kv-designsystem/react";
import { QuestionmarkCircleIcon, XMarkIcon } from "@navikt/aksel-icons";
import type { Coordinate } from "ol/coordinate";
import type { FeatureInfo } from "@/app/_components/MapComponent/Content";
import { useDictionary } from "@/components/I18nProvider";
import type { ProductMetadata } from "@/lib/schemas/product";
import { getLayer } from "../layerUtils";
import { statusColors } from "../styleFunctions";
import { CoordinateSection } from "./CoordinateSection";
import styles from "./DekningskartOverlay.module.css";
import { FeatureInfoContent } from "./FeatureInfoContent";
import { HeightSection } from "./HeightSection";

const fullstendighetsDekningsLayers = [
  "fullstendig",
  "ufullstendig",
  "ikkeKartlagt",
  "ikkeRelevant",
];

export type LocationClickedInfo = {
  coordinate: Coordinate;
  featureInfoResults: FeatureInfo[];
};

interface DekningskartOverlayProps {
  metadata: ProductMetadata;
  layerVisibility: Record<string, boolean>;
  layerIds: string[];
  onVisibilityChange: (id: string, visible: boolean) => void;
  onFeatureInfoClose: () => void;
  locationClickedInfo?: LocationClickedInfo | null;
}
const SymbologyBox = ({
  status,
  label,
  tooltip,
}: {
  status?: string;
  label?: string;
  tooltip?: string;
}) => (
  <div className={styles.symbologyBox}>
    <div
      className={styles.symbologyColorBox}
      style={{ backgroundColor: statusColors.get(status ?? "") }}
    />
    <span>{label}</span>
    {tooltip && (
      <Tooltip content={tooltip}>
        <QuestionmarkCircleIcon />
      </Tooltip>
    )}
  </div>
);

export const DekningskartOverlay = ({
  metadata,
  layerVisibility,
  layerIds,
  onVisibilityChange,
  onFeatureInfoClose,
  locationClickedInfo,
}: DekningskartOverlayProps) => {
  const { coverageMap: t } = useDictionary();
  const showSymbology =
    layerVisibility.fullstendig ||
    layerVisibility.ufullstendig ||
    layerVisibility.ikkeKartlagt ||
    layerVisibility.ikkeRelevant;

  return (
    <div className={styles.overlay}>
      <div className={styles.leftColumn}>
        <div className={styles.columnContent}>
          <Card className={styles.mapControlCard}>
            <Heading level={3}>{metadata.title}</Heading>
            <Heading level={4} data-size={"xs"}>
              {t.layerView}
            </Heading>
            {(layerIds.includes("overview") ||
              layerIds.includes("coverage")) && (
              <Details defaultOpen>
                <Details.Summary>{t.viewCoverageMap}</Details.Summary>
                <Details.Content>
                  <Heading level={4} data-size={"2xs"}>
                    {t.selectDetailLevel}
                  </Heading>
                  <fieldset className={styles.controlFielsset}>
                    {layerIds.includes("overview") ? (
                      <LayerCheckbox
                        id="overview"
                        label={t.layers.overview.name}
                        visible={layerVisibility.overview}
                        onVisibilityChange={onVisibilityChange}
                      />
                    ) : null}
                    {layerIds.includes("coverage") ? (
                      <LayerCheckbox
                        id="coverage"
                        label={t.layers.coverage.name}
                        visible={layerVisibility.coverage}
                        onVisibilityChange={onVisibilityChange}
                      />
                    ) : null}
                  </fieldset>
                </Details.Content>
              </Details>
            )}
            {layerIds.includes("fullstendig") ||
            layerIds.includes("ufullstendig") ||
            layerIds.includes("ikkeKartlagt") ? (
              <Details defaultOpen>
                <Details.Summary>{t.viewCompletenessMap}</Details.Summary>
                <Details.Content>
                  <Heading level={4} data-size={"2xs"}>
                    {t.selectCoverageStatus}
                  </Heading>
                  <fieldset className={styles.controlFielsset}>
                    {fullstendighetsDekningsLayers.map(
                      (id) =>
                        layerIds.includes(id) && (
                          <LayerCheckbox
                            key={id}
                            id={id}
                            label={getLayer(t.layers, id)?.name}
                            visible={layerVisibility[id]}
                            onVisibilityChange={onVisibilityChange}
                          />
                        ),
                    )}
                  </fieldset>
                </Details.Content>
              </Details>
            ) : null}
          </Card>
          {showSymbology && (
            <Card className={styles.mapControlCard}>
              <Heading level={3} data-size="2xs">
                {t.legend}
              </Heading>
              <div className={styles.symbologyBoxContainer}>
                {fullstendighetsDekningsLayers.map(
                  (id) =>
                    layerVisibility[id] && (
                      <SymbologyBox
                        key={id}
                        status={id}
                        label={getLayer(t.layers, id)?.name}
                        tooltip={getLayer(t.layers, id)?.tooltip}
                      />
                    ),
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
      <div className={styles.rightColumn}>
        <div className={styles.columnContent}>
          {locationClickedInfo != null && (
            <Card
              className={`${styles.mapControlCard} ${styles.featureInfoCard}`}
            >
              <div className={styles.featureInfoContainer}>
                <div className={styles.featureInfoHeader}>
                  <Heading level={3} data-size="xs">
                    {t.information}
                  </Heading>

                  <Button
                    onClick={onFeatureInfoClose}
                    variant="tertiary"
                    aria-label={t.closeInfo}
                  >
                    <XMarkIcon></XMarkIcon>
                  </Button>
                </div>
                <HeightSection position={locationClickedInfo.coordinate} />
                {locationClickedInfo.coordinate && (
                  <Details defaultOpen>
                    <Details.Summary>{t.coordinates}</Details.Summary>
                    <Details.Content>
                      <CoordinateSection
                        coord={locationClickedInfo.coordinate}
                        crs="EUREF89 UTM33"
                      />
                    </Details.Content>
                  </Details>
                )}

                {locationClickedInfo.featureInfoResults.length > 0 && (
                  <Details defaultOpen>
                    <Details.Summary>{t.featureInfo}</Details.Summary>
                    <Details.Content>
                      <FeatureInfoContent
                        featureInfos={locationClickedInfo.featureInfoResults}
                      />
                    </Details.Content>
                  </Details>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

interface LayerCheckboxProps {
  id: string;
  label?: string;
  visible: boolean;
  onVisibilityChange: (id: string, visible: boolean) => void;
}

const LayerCheckbox = ({
  id,
  label,
  visible,
  onVisibilityChange,
}: LayerCheckboxProps) => (
  <Checkbox
    checked={visible}
    label={label}
    onChange={(event) => onVisibilityChange(id, event.target.checked)}
  />
);
