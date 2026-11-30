"use client";

import { Button, Card, Heading, Tag } from "@kv-designsystem/react";
import {
  CheckmarkIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FilesIcon,
} from "@navikt/aksel-icons";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useState } from "react";
import AddToDownloadsButton from "@/app/_components/addToDownloads/AddToDownloadsButton";
import AddToMapButton from "@/app/_components/addToMap/AddToMapButton";
import {
  AccessStateTag,
  type AccessTagContext,
} from "@/components/AccessStateTag/AccessStateTag";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { localizedPath } from "@/lib/i18n";
import { isAllowedThumbnailUrl } from "@/lib/isAllowedThumbnailUrl";
import { getProductTypeString } from "@/lib/productType";
import type { DatasetCardData } from "@/lib/types/dataset";
import { LOCATIONS, type Location, trackClick } from "@/posthog/posthog";
import type { DownloadItem } from "../addToDownloads/downloadStorage";
import styles from "./DatasetCard.module.css";

export type DatasetCardProps = DatasetCardData & {
  viewMode?: "grid" | "list";
  analyticsLocation?: Location;
  downloadableSeriesMembers?: DownloadItem[] | null;
};

const TYPE_TO_ACCESS_CONTEXT: Record<string, AccessTagContext> = {
  Tjeneste: "tjeneste",
  Tjenestelag: "tjenestelag",
  Applikasjon: "applikasjon",
  Datasettserie: "datasettserie",
};

export function DatasetCard({ viewMode = "grid", ...p }: DatasetCardProps) {
  const [copied, setCopied] = useState(false);
  const dict = useDictionary();
  const locale = useLocale();
  const t = dict.datasetCard;
  const typeLabel =
    p.organization ?? getProductTypeString(p.hierarchyLevel, dict.productTypes);
  const analyticsLocation = p.analyticsLocation ?? LOCATIONS.SearchPage;

  const isService = p.typeTranslated === "Tjeneste";
  const isDataset =
    p.hierarchyLevel === "dataset" ||
    (p.hierarchyLevel === "series" && p.seriesType === "series_thematic");
  const canDownload = p.distributionProtocol === "GEONORGE:DOWNLOAD";
  const canShowMap = !!p.showMapLink && !!p.mapCapabilitiesUrl;
  const canCopy = isService && !!p.getCapabilitiesUrl;
  const applicationUrl =
    p.typeTranslated === "Applikasjon" ? p.distributionUrl : null;
  const fileDownloadUrl = p.fileDownloadUrl;
  const thumbnailUrl = isAllowedThumbnailUrl(p.thumbnailUrl)
    ? p.thumbnailUrl
    : null;

  const accessContext =
    TYPE_TO_ACCESS_CONTEXT[p.typeTranslated ?? ""] ?? "datasett";

  async function copyUrl() {
    if (!p.getCapabilitiesUrl) return;

    trackClick("copy-link", analyticsLocation, {
      datasetTitle: p.title,
      datasetUuid: p.uuid,
    });

    await navigator.clipboard.writeText(p.getCapabilitiesUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={viewMode === "list" ? styles.listMode : styles.gridMode}>
      <Card className={styles.productCard}>
        <div className={styles.thumbnailContainer}>
          {thumbnailUrl ? (
            <Image
              src={thumbnailUrl}
              alt=""
              fill
              sizes="(max-width: 767px) 100vw, 430px"
              className={styles.thumbnail}
            />
          ) : (
            <div className={styles.thumbnailFallback}>{t.noPreview}</div>
          )}
        </div>
        <div className={styles.contentWrapper}>
          {p.typeTranslated && (
            <div className={styles.badgeRow}>
              <AccessStateTag
                accessState={p.accessState}
                context={accessContext}
              />
              <Tag
                data-color="neutral"
                data-size="sm"
                className={styles.typeTag}
                title={typeLabel}
              >
                <span className={styles.typeTagText}>{typeLabel}</span>
              </Tag>
            </div>
          )}
          <Heading level={3} data-size={"sm"}>
            <Link
              className={styles.datasetLink}
              href={localizedPath(locale, `/metadata/${p.uuid}`)}
              onClick={() =>
                trackClick("open-dataset-card", analyticsLocation, {
                  datasetTitle: p.title,
                  datasetUuid: p.uuid,
                })
              }
            >
              {p.title}
            </Link>
          </Heading>
        </div>
        <div className={styles.buttonGroupContainer}>
          {p.downloadableSeriesMembers &&
            p.downloadableSeriesMembers.length > 0 && (
              <AddToDownloadsButton
                size={"sm"}
                trackingItem={{ uuid: p.uuid, name: p.title }}
                items={p.downloadableSeriesMembers}
                location={"header"}
              />
            )}
          {applicationUrl && (
            <CardActionButton
              onClick={() => {
                window.open(applicationUrl, "_blank", "noopener");
              }}
              label={t.website}
              icon={<ExternalLinkIcon aria-hidden />}
            />
          )}
          {p.thematicSeriesDownloadItem ? (
            <AddToDownloadsButton
              items={[p.thematicSeriesDownloadItem]}
              location={analyticsLocation}
              size="sm"
            />
          ) : canDownload && isDataset && p.distributionUrl ? (
            <AddToDownloadsButton
              items={[
                {
                  accessType: p.accessState,
                  uuid: p.uuid,
                  name: p.title,
                  organizationName: p.organization,
                  distributionUrl: p.distributionUrl,
                },
              ]}
              location={analyticsLocation}
              size="sm"
            />
          ) : null}
          {fileDownloadUrl && (
            <CardActionButton
              onClick={() => {
                trackClick("download-file-distribution", analyticsLocation, {
                  datasetTitle: p.title,
                  datasetUuid: p.uuid,
                });
                window.open(fileDownloadUrl, "_blank", "noopener");
              }}
              label={t.download}
              icon={<DownloadIcon aria-hidden />}
              variant="primary"
            />
          )}
          {canShowMap && (
            <AddToMapButton
              item={{
                addLayers: [],
                DistributionProtocol: "OGC:WMS",
                Uuid: p.uuid,
                Title: p.title,
                GetCapabilitiesUrl: p.mapCapabilitiesUrl ?? null,
              }}
              variant="secondary"
              size="sm"
              location={analyticsLocation}
            />
          )}
          {canCopy && (
            <CardActionButton
              onClick={copyUrl}
              label={copied ? t.linkCopied : t.copyLink}
              icon={
                copied ? (
                  <CheckmarkIcon aria-hidden />
                ) : (
                  <FilesIcon aria-hidden />
                )
              }
            />
          )}
        </div>
      </Card>
    </div>
  );
}

function CardActionButton({
  onClick,
  label,
  icon,
  variant = "secondary",
}: {
  onClick: () => void;
  label: string;
  icon: ReactNode;
  variant?: "primary" | "secondary";
}) {
  return (
    <Button variant={variant} data-size="sm" onClick={onClick}>
      {icon}
      {label}
    </Button>
  );
}
