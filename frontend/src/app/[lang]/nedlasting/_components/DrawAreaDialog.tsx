"use client";

import {
  Alert,
  Button,
  Dialog,
  Heading,
  Paragraph,
} from "@kv-designsystem/react";
import { Polygon } from "ol/geom";
import Draw, { type DrawEvent } from "ol/interaction/Draw";
import Modify, { type ModifyEvent } from "ol/interaction/Modify";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Fill from "ol/style/Fill";
import Stroke from "ol/style/Stroke";
import Style from "ol/style/Style";
import { useEffect, useMemo, useRef, useState } from "react";
import MapComponent from "@/app/_components/MapComponent/MapComponent";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { intlLocale, type Locale } from "@/lib/i18n";
import { format } from "@/lib/i18n/dictionary";
import { LOCATIONS, trackClick } from "@/posthog/posthog";
import styles from "./DrawAreaDialog.module.css";

// Brukes når nedlastings-API-et ikke oppgir maxArea for datasettet. API-et
// sjekker ikke arealet ved bestilling, så uten grense ville et for stort
// område først feilet hos leverandøren. 1000 km² er laveste kjente grense.
const DEFAULT_MAX_AREA_KM2 = 1000;

// Tallformat etter språk, f.eks. "15 953,3" på norsk og "15,953.3" på engelsk
function formatKm2(km2: number, locale: Locale): string {
  return km2.toLocaleString(intlLocale(locale), { maximumFractionDigits: 1 });
}

type DrawAreaDialogProps = {
  open: boolean;
  // null betyr at nedlastings-API-et ikke har oppgitt noen grense
  maxAreaKm2: number | null;
  onCloseAction: () => void;
  onConfirmAction: (coordinates: string) => void;
};

function polygonToCoordinateString(polygon: Polygon): string {
  const [ring] = polygon.getCoordinates();
  return ring.flat().join(" ");
}

export function DrawAreaDialog({
  open,
  maxAreaKm2,
  onCloseAction,
  onConfirmAction,
}: DrawAreaDialogProps) {
  const { downloadPage, common } = useDictionary();
  const t = downloadPage.drawArea;
  const locale = useLocale();
  const componentRef = useRef<HTMLDivElement>(null);
  const [areaM2, setAreaM2] = useState<number | null>(null);
  const [coordinates, setCoordinates] = useState<string | null>(null);

  const vectorSource = useMemo(() => new VectorSource(), []);
  const vectorLayer = useMemo(
    () =>
      new VectorLayer({
        source: vectorSource,
        style: new Style({
          fill: new Fill({ color: "rgba(0, 96, 190, 0.2)" }),
          stroke: new Stroke({ color: "#0060be", width: 2 }),
        }),
      }),
    [vectorSource],
  );
  const draw = useMemo(
    () => new Draw({ source: vectorSource, type: "Polygon" }),
    [vectorSource],
  );
  const modify = useMemo(
    () => new Modify({ source: vectorSource }),
    [vectorSource],
  );

  useEffect(() => {
    if (!open) {
      vectorSource.clear();
      setAreaM2(null);
      setCoordinates(null);
    }
  }, [open, vectorSource]);

  useEffect(() => {
    const updateFromGeometry = (geometry: Polygon) => {
      setAreaM2(geometry.getArea());
      setCoordinates(polygonToCoordinateString(geometry));
    };

    const handleDrawStart = () => {
      vectorSource.clear();
      setAreaM2(null);
      setCoordinates(null);
    };

    const handleDrawEnd = (event: DrawEvent) => {
      const geometry = event.feature.getGeometry();
      if (geometry instanceof Polygon) updateFromGeometry(geometry);
    };

    const handleModifyEnd = (event: ModifyEvent) => {
      const geometry = event.features.item(0)?.getGeometry();
      if (geometry instanceof Polygon) updateFromGeometry(geometry);
    };

    draw.on("drawstart", handleDrawStart);
    draw.on("drawend", handleDrawEnd);
    modify.on("modifyend", handleModifyEnd);

    return () => {
      draw.un("drawstart", handleDrawStart);
      draw.un("drawend", handleDrawEnd);
      modify.un("modifyend", handleModifyEnd);
    };
  }, [draw, modify, vectorSource]);

  const areaKm2 = areaM2 === null ? null : areaM2 / 1_000_000;
  const effectiveMaxAreaKm2 = maxAreaKm2 ?? DEFAULT_MAX_AREA_KM2;
  const isTooLarge = areaKm2 !== null && areaKm2 > effectiveMaxAreaKm2;

  const interactions = useMemo(() => [draw, modify], [draw, modify]);

  return (
    <Dialog open={open} onClose={onCloseAction} className={styles.dialog}>
      <Dialog.Block className={styles.titleBlock}>
        <Heading level={2} data-size="xs">
          {t.heading}
        </Heading>
        <Paragraph>{t.description}</Paragraph>
      </Dialog.Block>
      <Dialog.Block className={styles.mapBlock}>
        <div className={styles.mapContainer} ref={componentRef}>
          {open ? (
            <MapComponent
              backgroundLayerName="topograyscale"
              layers={[vectorLayer]}
              interactions={interactions}
              controls={["scale", "movement"]}
              fullScreenElementRef={componentRef}
            />
          ) : null}
        </div>
        {areaKm2 !== null ? (
          <Paragraph data-size="sm">
            {format(t.selectedArea, {
              area: formatKm2(areaKm2, locale),
              max: formatKm2(effectiveMaxAreaKm2, locale),
            })}
          </Paragraph>
        ) : null}
        {isTooLarge ? (
          <Alert data-color="danger" data-size="sm">
            {t.tooLarge}
          </Alert>
        ) : null}
      </Dialog.Block>
      <Dialog.Block>
        <div className={styles.buttonRow}>
          <Button type="button" variant="secondary" onClick={onCloseAction}>
            {common.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!coordinates || isTooLarge}
            onClick={() => {
              if (coordinates) {
                trackClick("use-drawn-area", LOCATIONS.DownloadPage);
                onConfirmAction(coordinates);
              }
            }}
          >
            {t.confirm}
          </Button>
        </div>
      </Dialog.Block>
    </Dialog>
  );
}
