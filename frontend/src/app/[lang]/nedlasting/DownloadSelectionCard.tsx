"use client";

import { Button, Card, Heading, Tag } from "@kv-designsystem/react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ExternalLinkIcon,
} from "@navikt/aksel-icons";
import { useId, useState } from "react";
import AddToDownloadsButton from "@/app/_components/addToDownloads/AddToDownloadsButton";
import { AccessStateTag } from "@/components/AccessStateTag/AccessStateTag";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { localizedPath } from "@/lib/i18n";
import type { HierarchyLevel } from "@/lib/schemas/common";
import type { DownloadOptions } from "@/lib/schemas/download";
import { LOCATIONS, trackClick } from "@/posthog/posthog";
import { DownloadOptionsForm } from "./DownloadOptionsForm";
import styles from "./DownloadSelectionCard.module.css";
import type { DownloadSelection } from "./downloadUtils";

export type DownloadSelectionCardProps = {
  uuid: string;
  title: string;
  organization: string | null;
  hierarchyLevel: HierarchyLevel | null;
  accessState: "restricted" | "open" | "protected" | null;
  distributionUrl: string;
  options: DownloadOptions | null;
  isLoadingOptions: boolean;
  selection: DownloadSelection;
  onSelectionChangeAction: (uuid: string, selection: DownloadSelection) => void;
  isOrdering?: boolean;
  defaultExpanded?: boolean;
};

export function DownloadSelectionCard({
  uuid,
  title,
  organization,
  hierarchyLevel,
  accessState,
  distributionUrl,
  options,
  isLoadingOptions,
  selection,
  onSelectionChangeAction,
  isOrdering = false,
  defaultExpanded = false,
}: DownloadSelectionCardProps) {
  const dictionary = useDictionary();
  const t = dictionary.productTypes;
  const [expanded, setExpanded] = useState(defaultExpanded);
  const locale = useLocale();

  const typeLabel = hierarchyLevel ? t[hierarchyLevel] : t.default;

  const detailsId = useId();

  return (
    <Card className={styles.card}>
      <div className={styles.infoRow}>
        <div className={styles.info}>
          <Button
            variant="tertiary"
            data-size="sm"
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={
              expanded
                ? dictionary.common.hideDetails
                : dictionary.common.showDetails
            }
            onClick={() => setExpanded((isExpanded) => !isExpanded)}
          >
            {expanded ? (
              <ChevronUpIcon aria-hidden />
            ) : (
              <ChevronDownIcon aria-hidden />
            )}
          </Button>
          <div className={styles.titleAndTags}>
            {hierarchyLevel ? (
              <div className={styles.badgeRow}>
                <AccessStateTag
                  accessState={accessState}
                  context={hierarchyLevel}
                />
                <Tag
                  data-color="neutral"
                  data-size="sm"
                  className={styles.typeTag}
                >
                  {organization ?? typeLabel}
                </Tag>
              </div>
            ) : null}
            <Heading level={3} data-size={"xs"}>
              {title}
            </Heading>
          </div>
        </div>
        <div className={styles.actions}>
          <Button
            className={styles.productPageButton}
            asChild
            variant="secondary"
            data-size={"sm"}
          >
            <a
              href={localizedPath(locale, `/metadata/${uuid}`)}
              onClick={() =>
                trackClick("open-dataset-card", LOCATIONS.DownloadPage, {
                  datasetTitle: title,
                  datasetUuid: uuid,
                })
              }
            >
              <ExternalLinkIcon aria-hidden={"true"} />
              <span>{dictionary.downloadPage.list.productPage}</span>
            </a>
          </Button>
          <AddToDownloadsButton
            items={[
              {
                accessType: accessState,
                uuid,
                name: title,
                organizationName: organization,
                distributionUrl,
              },
            ]}
            location={LOCATIONS.DownloadPage}
            size="sm"
          />
        </div>
      </div>
      {expanded ? (
        <div id={detailsId} className={styles.expandedContent}>
          <DownloadOptionsForm
            isLoading={isLoadingOptions}
            options={options}
            selection={selection}
            onSelectionChangeAction={(newSelection) =>
              onSelectionChangeAction(uuid, newSelection)
            }
            isOrdering={isOrdering}
          />
        </div>
      ) : null}
    </Card>
  );
}
