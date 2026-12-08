"use client";

import { Button, Dropdown } from "@kv-designsystem/react";
import { EnterIcon } from "@navikt/aksel-icons";
import type { Route } from "next";
import Image from "next/image";
import { useDictionary } from "@/components/I18nProvider";
import { basePath } from "@/lib/basePath";
import styles from "./LoginDropdown.module.css";

export function LoginDropdown({
  id,
  className,
  geoIdHref,
  ansattportenHref,
  onOpen,
  onNavigate,
}: {
  id: string;
  className?: string;
  geoIdHref: Route;
  ansattportenHref: Route;
  onOpen: () => void;
  onNavigate: (provider: "geoid" | "ansattporten") => void;
}) {
  const isProd = window.location.hostname === "kartkatalog.geonorge.no";
  const showAPLoginFromLocalStorage =
    localStorage.getItem("showAPLogin") === "true";

  const showApLogin = !isProd || showAPLoginFromLocalStorage;
  const t = useDictionary().header;
  return (
    <>
      <Button
        variant="tertiary"
        className={className}
        popovertarget={id}
        onClick={onOpen}
      >
        <EnterIcon aria-hidden />
        {t.login}
      </Button>
      <Dropdown id={id}>
        <Dropdown.List>
          <Dropdown.Item>
            <Dropdown.Button asChild>
              <a href={geoIdHref} onClick={() => onNavigate("geoid")}>
                <Image
                  src={`${basePath}/geonorge-symbol.svg`}
                  alt=""
                  width={26}
                  height={33}
                  className={styles.providerIcon}
                />
                {t.loginWithGeoId}
              </a>
            </Dropdown.Button>
          </Dropdown.Item>
          {showApLogin && (
            <Dropdown.Item>
              <Dropdown.Button asChild>
                <a
                  href={ansattportenHref}
                  onClick={() => onNavigate("ansattporten")}
                >
                  <Image
                    src={`${basePath}/digdir-symbol.svg`}
                    alt=""
                    width={33}
                    height={33}
                    className={styles.providerIcon}
                  />
                  {t.loginWithAnsattporten}
                </a>
              </Dropdown.Button>
            </Dropdown.Item>
          )}
        </Dropdown.List>
      </Dropdown>
    </>
  );
}
