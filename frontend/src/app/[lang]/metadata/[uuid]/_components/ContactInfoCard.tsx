"use client";
import { Card, Heading } from "@kv-designsystem/react";
import { EnvelopeClosedIcon } from "@navikt/aksel-icons";
import { useDictionary } from "@/components/I18nProvider";
import type { Contact } from "@/lib/schemas/product";
import styles from "./ContactInfoCard.module.css";

type ContactInfoCardProps = {
  contactMetadata: Contact | null;
  contactOwner: Contact | null;
  contactPublisher: Contact | null;
};

export function ContactInfoCard({
  contactMetadata,
  contactOwner,
  contactPublisher,
}: ContactInfoCardProps) {
  const t = useDictionary().productPage.contact;
  const contactRows = [
    { title: t.metadata, email: contactMetadata?.email ?? null },
    { title: t.owner, email: contactOwner?.email ?? null },
    { title: t.publisher, email: contactPublisher?.email ?? null },
  ];
  return (
    <Card className={styles.card}>
      <Heading data-size="xs">{t.heading}</Heading>
      <div className={styles.contacts}>
        {contactRows.map((row) => (
          <div key={row.title} className={styles.contact}>
            <p className={styles.contactTitle}>{row.title}</p>
            <p className={styles.contactEmail}>
              <EnvelopeClosedIcon aria-hidden />
              {row.email ? (
                <a href={`mailto:${row.email}`}>{row.email}</a>
              ) : (
                "-"
              )}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}
