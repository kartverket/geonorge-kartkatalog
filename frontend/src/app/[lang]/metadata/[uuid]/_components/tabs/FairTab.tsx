"use client";

import { Button, Details, Heading } from "@kv-designsystem/react";
import { CheckmarkIcon, MinusIcon, XMarkIcon } from "@navikt/aksel-icons";
import { type MouseEvent, useState } from "react";
import accordionGroupStyles from "@/app/[lang]/metadata/[uuid]/_components/shared/AccordionGroup.module.css";
import { TabPanel } from "@/app/[lang]/metadata/[uuid]/_components/shared/TabPanel";
import type { ProductFairStatus } from "@/lib/schemas/product";
import { LOCATIONS, trackClick } from "@/posthog/posthog";
import styles from "./FairTab.module.css";

function CriterionStatus({ fulfilled }: { fulfilled: boolean | null }) {
  if (fulfilled === null) return <MinusIcon aria-hidden />;
  return fulfilled ? <CheckmarkIcon aria-hidden /> : <XMarkIcon aria-hidden />;
}

export function FairTab({ fairStatus }: { fairStatus: ProductFairStatus }) {
  const [showLevels, setShowLevels] = useState(false);

  const onAccordionClick = (
    event: MouseEvent<HTMLElement>,
    principleLabel: string,
  ) => {
    const detailsElement = event.currentTarget.closest("details");

    trackClick("toggle-accordion", LOCATIONS.MetadataPageTabs, {
      accordionTitle: principleLabel,
      isExpanded: !detailsElement?.open,
    });
  };

  return (
    <TabPanel value="quality">
      <div className={styles.headingGroup}>
        <Heading data-size="sm">Metadatakvalitet (FAIR-status)</Heading>
        <p>
          En FAIR-status gir en kort vurdering av hvor godt et datasett følger
          FAIR-prinsippene: Findable (søkbarhet), Accessible (tilgjengelighet),
          Interoperabel (interoperabilitet), Reusable (gjenbrukbar).
        </p>
        {showLevels && (
          <ul>
            {fairStatus.rating.Levels.map((level) => (
              <li key={level.Status}>{level.Description}</li>
            ))}
          </ul>
        )}
        <Button
          variant="tertiary"
          className={styles.showMoreButton}
          onClick={() => {
            trackClick(
              showLevels ? "hide-fair-tab" : "show-more-fair-tab",
              LOCATIONS.MetadataPageTabs,
            );
            setShowLevels((v) => !v);
          }}
        >
          {showLevels ? "Skjul" : "Vis mer"}
        </Button>
      </div>
      <div className={styles.headingGroup}>
        <Heading data-size="sm">Resultater for dette datasettet</Heading>
        <p>Total vurdering: {fairStatus.totalPercent ?? "-"}%.</p>
      </div>
      <div className={accordionGroupStyles.accordionGroup}>
        {fairStatus.principles.map((principle) => (
          <Details key={principle.Code}>
            <Details.Summary
              onClick={(event) => onAccordionClick(event, principle.Label)}
            >
              {principle.Label}
            </Details.Summary>
            <Details.Content>
              <p className={accordionGroupStyles.detailText}>
                <strong>
                  {principle.Label.split(" (")[0]}:{" "}
                  {principle.StatusPerCent ?? "-"}%
                </strong>
              </p>
              <ul className={styles.criteriaGroupList}>
                {principle.CriteriaGroups.map((group) => (
                  <li key={group.Code}>
                    {group.Label}
                    <ul className={styles.criteriaList}>
                      {group.Criteria.map((criterion) => (
                        <li
                          key={criterion.Code}
                          className={styles.criteriaItem}
                        >
                          <CriterionStatus fulfilled={criterion.Fulfilled} />
                          <span>{criterion.Description}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </Details.Content>
          </Details>
        ))}
      </div>
    </TabPanel>
  );
}
