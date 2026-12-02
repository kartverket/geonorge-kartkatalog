"use client";

import { Button, Card, Heading, Paragraph, Tag } from "@kv-designsystem/react";
import {
  ExternalLinkIcon,
  FileTextIcon,
  PencilBoardIcon,
  TasklistStartIcon,
} from "@navikt/aksel-icons";
import { TabPanel } from "@/app/[lang]/metadata/[uuid]/_components/shared/TabPanel";
import { formatDate } from "@/app/[lang]/metadata/[uuid]/_utils/utils";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { type Dictionary, format } from "@/lib/i18n/dictionary";
import type { ProduktarkItem } from "@/lib/schemas/produktark";
import type { ProduktspesifikasjonItem } from "@/lib/schemas/produktspesifikasjon";
import type { TegnereglerItem } from "@/lib/schemas/tegneregler";
import { LOCATIONS, trackClick } from "@/posthog/posthog";
import styles from "./ProductDocumentationTab.module.css";

type ProductDocumentationProps = {
  tegneregler: TegnereglerItem | null;
  produktark: ProduktarkItem | null;
  produktspesifikasjon: ProduktspesifikasjonItem | null;
};

type DocumentationAction = {
  label: string;
  url: string;
};

type DocumentationCardBase = {
  title: string;
  status?: string | null;
  paragraph: string;
  icon: React.ReactNode;
  dateSubmitted?: string | null;
};

type ActionDocumentationCard = DocumentationCardBase & {
  kind: "actions";
  actions: DocumentationAction[];
};

type DocumentationCard = ActionDocumentationCard;

type ActionCardConfig = Omit<ActionDocumentationCard, "kind" | "actions"> & {
  actions: Array<DocumentationAction | null>;
};

type DocumentationTexts = Dictionary["productPage"]["documentation"];

export function ProductDocumentationTab({
  tegneregler,
  produktark,
  produktspesifikasjon,
}: ProductDocumentationProps) {
  const t = useDictionary().productPage.documentation;
  const cards = [
    createTegnereglerCard(t, tegneregler),
    createProduktarkCard(t, produktark),
    createProduktspesifikasjonCard(t, produktspesifikasjon),
  ].filter(isDefined);

  return (
    <TabPanel value="documentation">
      <div className={styles.cardWrapper}>
        {cards.map((card) => (
          <DocumentationCard key={card.title} card={card} />
        ))}
      </div>
    </TabPanel>
  );
}

function DocumentationCard({ card }: { card: DocumentationCard }) {
  return (
    <Card className={styles.card}>
      <div className={styles.cardBody}>
        <DocumentationCardBody card={card} />
      </div>
    </Card>
  );
}

function DocumentationCardBody({ card }: { card: DocumentationCard }) {
  const t = useDictionary().productPage.documentation;
  const locale = useLocale();
  return (
    <>
      <div className={styles.tagGroup}>
        {card.icon}
        <StatusTag status={card.status} />
      </div>
      <Heading data-size="sm">{card.title}</Heading>
      <Paragraph data-size="md">{card.paragraph}</Paragraph>
      <div className={styles.cardButtonRow}>
        {card.actions.map((action, index) => (
          <Button
            key={action.label}
            asChild
            variant={index === 0 ? "primary" : "secondary"}
            className={styles.cardButton}
          >
            <a
              target="_blank"
              rel="noreferrer"
              href={action.url}
              onClick={() =>
                trackClick(
                  "open-documentation-card-link",
                  LOCATIONS.MetadataPageTabs,
                  {
                    cardTitle: card.title,
                    linkLabel: action.label,
                  },
                )
              }
            >
              <span className={styles.cardButtonContent}>
                <ExternalLinkIcon aria-hidden />
                <span>{action.label}</span>
              </span>
            </a>
          </Button>
        ))}
      </div>
      <Paragraph data-size="sm" className={styles.dateText}>
        {card.dateSubmitted
          ? format(t.datePublished, {
              date: formatDate(locale, card.dateSubmitted),
            })
          : null}
      </Paragraph>
    </>
  );
}

function StatusTag({ status }: { status?: string | null }) {
  if (!status) {
    return null;
  }

  return (
    <Tag
      data-color={
        status.toLocaleLowerCase() === "gyldig" ||
        status.toLocaleLowerCase() === "sosi godkjent"
          ? "success"
          : "warning"
      }
      data-size="sm"
    >
      {status}
    </Tag>
  );
}

function createTegnereglerCard(
  t: DocumentationTexts,
  tegneregler: TegnereglerItem | null,
): ActionDocumentationCard | null {
  return createActionCard({
    title: t.tegnereglerTitle,
    status: tegneregler?.status,
    paragraph: t.tegnereglerDescription,
    icon: <PencilBoardIcon aria-hidden className={styles.icon} />,
    dateSubmitted: tegneregler?.dateSubmitted,
    actions: [
      createAction(t.viewTegneregler, tegneregler?.documentreference),
      createAction(t.viewCartography, tegneregler?.cartographyFile),
      createAction(t.moreVersions, tegneregler?.id),
    ],
  });
}

function createProduktarkCard(
  t: DocumentationTexts,
  produktark: ProduktarkItem | null,
): ActionDocumentationCard | null {
  return createActionCard({
    title: t.produktarkTitle,
    status: produktark?.status,
    paragraph: t.produktarkDescription,
    icon: <FileTextIcon aria-hidden className={styles.icon} />,
    dateSubmitted: produktark?.dateSubmitted,
    actions: [
      createAction(t.viewProduktark, produktark?.documentreference),
      createAction(t.moreVersions, produktark?.id),
    ],
  });
}

function createProduktspesifikasjonCard(
  t: DocumentationTexts,
  produktspesifikasjon: ProduktspesifikasjonItem | null,
): ActionDocumentationCard | null {
  return createActionCard({
    title: t.produktspesifikasjonTitle,
    status: produktspesifikasjon?.status,
    paragraph: t.produktspesifikasjonDescription,
    icon: <TasklistStartIcon aria-hidden className={styles.icon} />,
    dateSubmitted: produktspesifikasjon?.dateSubmitted,
    actions: [
      createAction(
        t.viewProduktspesifikasjon,
        produktspesifikasjon?.documentreference,
      ),
      createAction(t.viewDataModel, produktspesifikasjon?.applicationSchema),
      createAction(t.viewGmlSchema, produktspesifikasjon?.gmlApplicationSchema),
      createAction(t.moreVersions, produktspesifikasjon?.id ?? null),
    ],
  });
}

function createAction(
  label: string,
  url?: string | null,
): DocumentationAction | null {
  if (!url) {
    return null;
  }

  return { label, url };
}

function createActionCard({
  actions,
  ...card
}: ActionCardConfig): ActionDocumentationCard | null {
  const definedActions = createActions(actions);

  if (definedActions.length === 0) {
    return null;
  }

  return {
    kind: "actions",
    ...card,
    actions: definedActions,
  };
}

function createActions(
  actions: Array<DocumentationAction | null>,
): DocumentationAction[] {
  return actions.filter(isDefined);
}

function isDefined<T>(value: T | null): value is T {
  return value !== null;
}
