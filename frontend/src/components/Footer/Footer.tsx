// forslag til avgjørelse:
// dropper kv-komponenter
// for at footer skal være server component
// fordi footeren er statisk
// kan endres senere ved å legge til use client

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { getDictionary, getLocale } from "@/app/[lang]/dictionaries";
import { basePath } from "@/lib/basePath";
import type { Dictionary } from "@/lib/i18n/dictionary";
import styles from "./Footer.module.css";

type FooterKey = keyof Dictionary["footer"];

// hrefEn: English URL where one exists; falls back to href.
const OM_NETTSTEDET: { key: FooterKey; href: Route; hrefEn?: Route }[] = [
  {
    key: "aboutGeonorge",
    href: "https://www.geonorge.no/aktuelt/om-geonorge/",
  },
  {
    key: "accessibilityStatement",
    href: "https://uustatus.no/nb/erklaringer/publisert/8f3210cf-aa22-4d32-9fda-4460e3c3e05a\n",
  },
  {
    key: "privacyAndCookies",
    href: "https://www.geonorge.no/aktuelt/Se-siste-nyheter/nyheter2/annet/personvern-og-bruk-av-cookies/",
  },
];

const KONTAKT: { prefix: FooterKey; label: string; href?: string }[] = [
  { prefix: "phone", label: "32 11 80 00", href: "tel:+4732118000" },
  {
    prefix: "email",
    label: "post@norgedigitalt.no",
    href: "mailto:post@norgedigitalt.no",
  },
  { prefix: "orgNumber", label: "971 040 238" },
];

export async function Footer() {
  const t = (await getDictionary()).footer;
  const locale = await getLocale();
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Image
            src={`${basePath}/geonorge-logo-hvit.svg`}
            alt={t.logoAlt}
            width={262}
            height={41}
          />
          <p className={`${styles.tagline} ${styles.taglineKV}`}>
            {t.serviceFrom}
            <Image
              src={`${basePath}/KV-logo.svg`}
              alt="Kartverket"
              width={125}
              height={34}
            />
          </p>
          <p className={`${styles.tagline} ${styles.taglineND}`}>
            {t.inCollaborationWith}
            <Image
              src={`${basePath}/norge-digitalt-logo.svg`}
              alt="Norge Digitalt"
              width={100}
              height={100}
            />
          </p>
        </div>

        {/* Resembles breadcrumbs.label (nav aria-label) added in PR 464 */}
        <nav aria-label={t.footerMenu} className={styles.columns}>
          <section>
            <h2 className={styles.heading}>{t.aboutSite}</h2>
            <ul className={styles.linkList}>
              {OM_NETTSTEDET.map((item) => (
                <li key={item.key}>
                  <Link
                    href={
                      locale === "en" && item.hrefEn ? item.hrefEn : item.href
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t[item.key]}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className={styles.heading}>{t.contact}</h2>
            <ul className={styles.linkList}>
              {KONTAKT.map((item) => (
                <li key={item.label}>
                  {t[item.prefix]}
                  {item.href ? (
                    <a href={item.href}>{item.label}</a>
                  ) : (
                    <span>{item.label}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </nav>
      </div>
    </footer>
  );
}
