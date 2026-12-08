"use client";

import {
  Avatar,
  Badge,
  Button,
  Details,
  Divider,
  Heading,
} from "@kv-designsystem/react";
import {
  DownloadIcon,
  LanguageIcon,
  LocationPinIcon,
  MagnifyingGlassIcon,
} from "@navikt/aksel-icons";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type MouseEvent, useState } from "react";
import { useDictionary, useLocale } from "@/components/I18nProvider";
import { basePath, isBeta } from "@/lib/basePath";
import { otherLocale, switchLocalePath } from "@/lib/i18n";
import { persistCulture } from "@/lib/i18n/culture";
import { type Dictionary, format } from "@/lib/i18n/dictionary";
import { LOCATIONS, trackClick, trackEvent } from "@/posthog/posthog";
import styles from "./HeaderMenu.module.css";
import { LoginDropdown } from "./LoginDropdown";
import { ProfileContent } from "./ProfileContent";

type HeaderDictionary = Dictionary["header"];

// trackingId is the Norwegian label; kept stable so PostHog event names do not vary with language.
type MenuLink = {
  key: keyof HeaderDictionary["headerLinks"];
  trackingId: string;
  href: Route;
  // Uten engelsk side får lenken «(NO)» på engelsk
  hasEnglishPage?: boolean;
};
type MenuSection = {
  key: keyof HeaderDictionary["sections"];
  trackingId: string;
  links: MenuLink[];
};

const MENU_SECTIONS: MenuSection[] = [
  {
    key: "mapData",
    trackingId: "Kartdata",
    links: [
      {
        key: "mapCatalogue",
        trackingId: "Kartkatalogen",
        href: "https://kartkatalog.geonorge.no/",
        hasEnglishPage: true,
      },
      {
        key: "accessAndPasswords",
        trackingId: "Tilgang og passord",
        href: "https://www.geonorge.no/kartdata/tilgang-og-passord/",
      },
      {
        key: "datasetsInGeonorge",
        trackingId: "Datasett i Geonorge",
        href: "https://www.geonorge.no/kartdata/datasett-i-geonorge/",
      },
    ],
  },
  {
    key: "news",
    trackingId: "Aktuelt",
    links: [
      {
        key: "latestNews",
        trackingId: "Nyheter",
        href: "https://www.geonorge.no/aktuelt/Se-siste-nyheter/",
      },
      {
        key: "alerts",
        trackingId: "Varsler og driftsmeldinger",
        href: "https://register.geonorge.no/register/varsler",
        hasEnglishPage: true,
      },
      {
        key: "aboutGeonorge",
        trackingId: "Om Geonorge",
        href: "https://www.geonorge.no/aktuelt/om-geonorge/",
      },
    ],
  },
  {
    key: "geodataWork",
    trackingId: "Geodataarbeid",
    links: [
      {
        key: "standardisation",
        trackingId: "Standardisering",
        href: "https://www.geonorge.no/Geodataarbeid/standardisering/",
      },
      {
        key: "guides",
        trackingId: "Veiledere",
        href: "https://www.geonorge.no/Geodataarbeid/veiledere/",
      },
      {
        key: "geographicInfrastructure",
        trackingId: "Geografisk infrastruktur",
        href: "https://www.geonorge.no/Geodataarbeid/geografisk-infrastruktur/",
      },
      {
        key: "publicMapBase",
        trackingId: "Det offentlige kartgrunnlaget",
        href: "https://www.geonorge.no/Geodataarbeid/det-offentlige-kartgrunnlaget/",
      },
      {
        key: "administrativeInformation",
        trackingId: "Forvaltningsinformasjon",
        href: "https://forvaltningsinformasjon.geonorge.no/",
      },
      {
        key: "inspire",
        trackingId: "Inspire",
        href: "https://www.geonorge.no/Geodataarbeid/inspire/",
      },
    ],
  },
  {
    key: "tools",
    trackingId: "Verktøy",
    links: [
      {
        key: "registers",
        trackingId: "Registrene",
        href: "https://register.geonorge.no/",
        hasEnglishPage: true,
      },
      {
        key: "productSpecificationTools",
        trackingId: "Verktøy og veiledere for produktspesifikasjoner",
        href: "https://www.geonorge.no/verktoy/verktoy-for-produktspesifikasjon/",
      },
      {
        key: "apis",
        trackingId: "API-er og grensesnitt",
        href: "https://www.geonorge.no/verktoy/APIer-og-grensesnitt/",
      },
      {
        key: "otherResources",
        trackingId: "Andre ressurser",
        href: "https://www.geonorge.no/verktoy/andre-ressurser/",
      },
      {
        key: "myPage",
        trackingId: "Min side",
        href: "https://minside.geonorge.no/",
      },
    ],
  },
];

function MenuLinkList({
  links,
  closePanel,
}: {
  links: MenuLink[];
  closePanel: () => void;
}) {
  const { headerLinks, norwegianOnlyLink } = useDictionary().header;
  const onNavigate = (eventClicked: string) => {
    trackEvent(`${eventClicked}-clicked`, { location: LOCATIONS.HeaderMenu });
    closePanel();
  };

  return (
    <ul className={styles.linkList}>
      {links.map((link) => (
        <li key={link.key}>
          <Link
            href={link.href}
            hrefLang={link.hasEnglishPage ? undefined : "no"}
            onClick={() => onNavigate(link.trackingId)}
          >
            {link.hasEnglishPage
              ? headerLinks[link.key]
              : format(norwegianOnlyLink, { label: headerLinks[link.key] })}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function trackAccordionClick(
  event: MouseEvent<HTMLElement>,
  sectionTitle: string,
) {
  const detailsElement = event.currentTarget.closest("details");

  trackClick("toggle-accordion", LOCATIONS.HeaderMenu, {
    accordionTitle: sectionTitle,
    isExpanded: !detailsElement?.open,
  });
}

export function HeaderMenu({
  closePanel,
  userName,
  authReady,
  mapCount,
  downloadCount,
  findDataHref,
  mapHref,
  downloadHref,
  geoIdLoginHref,
  ansattportenLoginHref,
  posthogClickAction,
}: {
  closePanel: () => void;
  userName?: string;
  authReady: boolean;
  mapCount: number;
  downloadCount: number;
  findDataHref: Route;
  mapHref: string;
  downloadHref: string;
  geoIdLoginHref: Route;
  ansattportenLoginHref: Route;
  posthogClickAction: (clickItem: string) => void;
}) {
  const [view, setView] = useState<"nav" | "profile">("nav");
  const locale = useLocale();
  const { header, search } = useDictionary();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const switchLanguageHref = switchLocalePath(
    pathname,
    otherLocale(locale),
    searchParams.toString(),
  );

  const onActionNavigate = (clickItem: string) => {
    posthogClickAction(clickItem);
    closePanel();
  };

  return (
    <div className={styles.panel}>
      <div className={styles.panelInner}>
        <div className={styles.menuActions}>
          <Button asChild variant="tertiary" className={styles.inMenuFromSm}>
            <Link
              href={findDataHref}
              onClick={() => {
                onActionNavigate("finn-data");
              }}
            >
              <MagnifyingGlassIcon aria-hidden />
              {search.findData}
            </Link>
          </Button>
          <Button asChild variant="tertiary" className={styles.inMenuFromXl}>
            <a href={mapHref} onClick={() => onActionNavigate("kart")}>
              <Badge.Position
                overlap="circle"
                placement="top-left"
                className={styles.badge}
              >
                {mapCount > 0 && <Badge count={mapCount} data-color="danger" />}
                <LocationPinIcon aria-hidden />
              </Badge.Position>
              {header.map}
            </a>
          </Button>
          <Button asChild variant="tertiary" className={styles.inMenuFromXl}>
            <Link
              href={downloadHref as Route}
              onClick={() => onActionNavigate("nedlasting")}
            >
              <Badge.Position
                overlap="circle"
                placement="top-left"
                className={styles.badge}
              >
                {downloadCount > 0 && (
                  <Badge count={downloadCount} data-color="danger" />
                )}
                <DownloadIcon aria-hidden />
              </Badge.Position>
              {header.downloads}
            </Link>
          </Button>
          {!isBeta && (
            <Button asChild variant="tertiary">
              {/* Full page load: [lang] is the root layout, so client-side navigation between locales leaves stale content */}
              <a
                href={`${basePath}${switchLanguageHref}`}
                hrefLang={otherLocale(locale)}
                aria-label={header.switchLanguage}
                onClick={() => {
                  persistCulture(otherLocale(locale));
                  onActionNavigate("change-language");
                }}
              >
                <LanguageIcon aria-hidden />
                <span>{header.switchLanguageShort}</span>
              </a>
            </Button>
          )}
          {authReady &&
            (userName ? (
              <Button
                variant="tertiary"
                className={styles.inMenuFromSm}
                aria-expanded={view === "profile"}
                onClick={() => {
                  setView(view === "profile" ? "nav" : "profile");
                  posthogClickAction("profil");
                }}
              >
                <Avatar aria-hidden data-size="xs" />
                {userName}
              </Button>
            ) : (
              <LoginDropdown
                id="header-menu-login-dropdown"
                className={styles.inMenuFromSm}
                geoIdHref={geoIdLoginHref}
                ansattportenHref={ansattportenLoginHref}
                onOpen={() => posthogClickAction("login")}
                onNavigate={(provider) => onActionNavigate(`login-${provider}`)}
              />
            ))}
        </div>
        <Divider className={!isBeta ? styles.divider : styles.dividerHidden} />
        {view === "profile" && userName ? (
          <ProfileContent location={LOCATIONS.HeaderMenu} userName={userName} />
        ) : (
          <nav aria-label={header.mainMenu}>
            <ul className={styles.section}>
              {MENU_SECTIONS.map((section) => (
                <li key={section.key}>
                  <Heading data-size="sm">
                    {header.sections[section.key]}
                  </Heading>
                  <MenuLinkList links={section.links} closePanel={closePanel} />
                </li>
              ))}
            </ul>
            <div className={styles.accordions}>
              {MENU_SECTIONS.map((section) => (
                <Details key={section.key}>
                  <Details.Summary
                    onClick={(event) =>
                      trackAccordionClick(event, section.trackingId)
                    }
                  >
                    {header.sections[section.key]}
                  </Details.Summary>
                  <Details.Content>
                    <MenuLinkList
                      links={section.links}
                      closePanel={closePanel}
                    />
                  </Details.Content>
                </Details>
              ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
