"use client";

import { Button, Heading } from "@kv-designsystem/react";
import { FilesIcon } from "@navikt/aksel-icons";
import type { Coordinate } from "ol/coordinate";
import { useDictionary } from "@/components/I18nProvider";
import { LOCATIONS, trackClick } from "@/posthog/posthog";

interface CoordinateSectionProps {
  coord: Coordinate;
  crs: string;
}

export const CoordinateSection = ({ coord, crs }: CoordinateSectionProps) => {
  const { coverageMap: t } = useDictionary();
  const coordText = `${t.coordinateEast}: ${coord[0].toFixed(0)}, ${t.coordinateNorth}: ${coord[1].toFixed(0)}`;
  return (
    <>
      <Heading level={4} data-size="2xs">
        {t.coordinatesLabel}
      </Heading>
      <div>{`${coordText},`}</div>
      <div>{crs}</div>
      <Button
        variant="secondary"
        onClick={() => {
          trackClick("copy-coordinates", LOCATIONS.CoverageMap);
          navigator.clipboard.writeText(`${coordText}, ${crs}`);
        }}
      >
        <FilesIcon />
        {t.copyCoordinates}
      </Button>
    </>
  );
};
