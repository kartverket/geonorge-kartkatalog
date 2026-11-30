# Kartkatalog-frontend

## Beskrivelse

Brukergrensesnitt for å søke i og vise metadata som er registrert i GeoNetwork, samt bestille nedlasting. Henter alle data fra kartkatalog-backend og fungerer som en BFF (backend-for-frontend) mot nettleseren.

## Teknologi

| Kategori           | Teknologi                                                                           |
| ------------------ | ----------------------------------------------------------------------------------- |
| Rammeverk          | Next.js 16 (App Router, `cacheComponents`, `typedRoutes`, React Compiler), React 19 |
| Språk              | TypeScript 7 (strict)                                                               |
| Styling            | CSS Modules, KV Designsystem (`@kv-designsystem/react`), Aksel-ikoner               |
| Kart               | OpenLayers (`ol`), `proj4`                                                          |
| Validering         | Zod (backend-svar parses i `src/lib/schemas`)                                       |
| Analyse / samtykke | PostHog, CookieYes                                                                  |
| Lint / format      | Biome                                                                               |
| Bygg               | `output: "standalone"`, Docker (multi-stage, Node 26)                               |

Versjoner: se `package.json`.

## Prosjektstruktur

```
src/
├── app/
│   ├── [lang]/             Sider under /no og /en
│   │   ├── layout.tsx      Rot-layout, språk og I18nProvider
│   │   ├── dictionaries/   no.json og en.json
│   │   ├── page.tsx        Søkeside
│   │   ├── metadata/[uuid]/ Detaljside (+ dekningskart)
│   │   └── nedlasting/     Nedlastingsbestilling
│   ├── bff/                Route handlers (proxy mot backend)
│   ├── api.ts              Server-side klient mot backend
│   └── _components/        Route-nære komponenter (private mapper)
├── components/             Gjenbrukbare komponenter (Header, Footer, AuthProvider …)
├── lib/                    Hjelpere, Zod-skjemaer (`schemas/`), typer, `i18n/`
├── proxy.ts                Redirect for URL-er uten språksegment
└── posthog/                Analyseoppsett
```

Arbeidsregler og konvensjoner (serverkomponenter først, CSS Modules, breakpoints) står i `AGENTS.md`.

## Ruter

| Rute                                   | Beskrivelse                                     |
| -------------------------------------- | ----------------------------------------------- |
| `/[lang]`                              | Søk med fasetter, sortering, kort-/listevisning |
| `/[lang]/metadata/[uuid]`              | Detaljvisning av metadata                       |
| `/[lang]/metadata/[uuid]/dekningskart` | Dekningskart                                    |
| `/[lang]/nedlasting`                   | Nedlastingsbestilling (stegvis)                 |

## Språk (i18n)

Språkstøtten følger [Next.js-guiden](https://nextjs.org/docs/app/guides/internationalization). `no` og `en` er støttet, `no` er standard. Foreløpig er bare søkesiden og delte søkekomponenter oversatt; øvrige sider samt resten av Header og Footer kan vise norsk tekst også under `/en`. Titler, fasettverdier og andre data fra backend gjengis uten oversettelse. API-et endres ikke.

- `src/proxy.ts` videresender URL-er uten språksegment og beholder query-parametere. Språk velges fra `NEXT_LOCALE` (dersom gyldig), så `Accept-Language` (`no`, `nb`, `nn` → `no`; `en` → `en`), ellers `no`. `/bff`, `_next`, robots, sitemap og statiske filer er unntatt. Ugyldig språksegment gir 404.
- `src/app/[lang]/dictionaries/{no,en}.json` inneholder tekstene. Norsk ordbok definerer `Dictionary`-typen, slik at manglende engelske nøkler gir typefeil. Variabler i tekst bruker `{navn}` og `format()` fra `@/lib/i18n/dictionary`.
- Serverkomponenter bruker `getDictionary()`/`getLocale()` fra `@/app/[lang]/dictionaries` (via `next/root-params`); klientkomponenter bruker `useDictionary()`/`useLocale()` fra `@/components/I18nProvider`. Provideren ligger i `[lang]/layout.tsx` og setter `<html lang>`.
- Interne lenker bruker `localizedPath(locale, "/sti")` fra `@/lib/i18n`; denne opererer på app-stier uten `/beta`. `next/link` håndterer basePath, men vanlige form-actions og `<a href>` må selv prefikses med `basePath`. Språkvelgeren i Header beholder sti og søkeparametere og lagrer valget i `NEXT_LOCALE`.

For å oversette en ny side: legg til tilsvarende nøkler i begge JSON-filene; hent ordboken med `getDictionary()` på serveren eller `useDictionary()` i klientkomponenter; erstatt UI-tekster og tilpass interne lenker med `localizedPath()`. Hold API-identifikatorer og domenelogikk adskilt fra oversatte etiketter. For et nytt språk må `LOCALES`, språkforhandling, ordbokimport og språkvelger utvides. Kjør `npm run test:i18n`, `npm run ts-check`, `npm run lint` og `npm run build`.

`NEXT_LOCALE` settes ved eksplisitt språkvalg slik POC-en i PR #408 gjør. Avklar om den er en nødvendig cookie etter gjeldende samtykkepolicy før produksjonsutrulling.

## BFF-endepunkt (`/bff/*`)

Klientkomponenter bruker `bffPath` (`${basePath}/bff`) i stedet for å kalle backend direkte.

| Endepunkt                             | Backend-kall                                  | Brukes av                              |
| ------------------------------------- | --------------------------------------------- | -------------------------------------- |
| `GET /bff/search`                     | `GET /api/search`                             | Autocomplete i søkefeltet              |
| `GET /bff/metadata/[uuid]`            | `GET /metadata/{uuid}`                        | Nedlastingssiden                       |
| `GET /bff/download/options/[uuid]`    | `GET /api/download/options/{uuid}`            | Nedlastingssiden                       |
| `POST /bff/download/order`            | `POST /api/download/order`                    | Nedlastingssiden                       |
| `POST /bff/download/order-restricted` | `POST /api/download/order-restricted`         | Begrensede nedlastinger (Bearer-token) |
| `GET /bff/me/geoid`                   | `GET /api/me/geoid`                           | `AuthProvider`                         |
| `GET /bff/me`                         | – (leser autorisasjonsheader)                 | `AuthProvider` (Ansattporten)          |
| `GET /bff/auth/geoid/login`           | `GET /auth/geoid/login`                       | Innloggingsknapp i header              |
| `GET /bff/auth/geoid/callback`        | OIDC-callback                                 | GeoID (redirect-URI)                   |
| `POST /bff/auth/logout`               | `GET /auth/geoid/logout` (eller Ansattporten) | Profilmeny                             |
| `GET /bff/auth/ansattporten/login`    | – (setter provider-cookie, redirect)          | Innloggingsknapp i header              |

Serverkomponenter kaller backend direkte via `src/app/api.ts` (søk, metadata, linked-distributions, produktark, produktspesifikasjon, tegneregler, innsiktsgrupper).

## Miljøvariabler

Kopier `.env.example` → `.env.local`.

| Variabel                                                        | Beskrivelse                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------ |
| `API_BASE`                                                      | URL til backend, f.eks. `http://localhost:8080`              |
| `KATALOG_BASE_URL`                                              | Offentlig URL for frontend (origin-sjekk og `X-Forwarded-*`) |
| `REGISTER_BASE_URL`                                             | Register                                                     |
| `GEONETWORK_BASE_URL`                                           | Lenke til CSW-visning                                        |
| `EDITOR_BASE_URL`                                               | Lenke til metadataeditor                                     |
| `SITE_URL`                                                      | Brukes i strukturert data (SEO) på detaljsiden               |
| `NEXT_PUBLIC_BASE_PATH`                                         | Base path, f.eks. `/beta` – **bygges inn ved build**         |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST` | PostHog (bygges inn ved build)                               |
| `NEXT_PUBLIC_DISPLAY_FULL_URL`                                  | Full fetch-URL i Next-logging (debug)                        |

## Valg og beslutninger

- **Next.js App Router med BFF** – backend-URL og cookies holdes på server; klienten treffer kun `/bff`.
- **KV Designsystem** foretrekkes fremfor egne komponenter; styling i colocated CSS Modules.
- **Zod-parsing av backend-svar** gir tidlig feil ved kontraktsendringer.
- **OpenLayers** i klientkomponenter (dekningskart, tegn område, legg til i kart).
- **Base path** (`/beta`) støtter parallell drift med legacy under samme domene.
- **Nedlastingsvalg lagres i nettleseren** (`usePersistedDownloadSelections`, `mapStorage`).
- **Analyse kun etter samtykke** (CookieYes + PostHog).

## Ting man kan stusse ved

- **`NEXT_PUBLIC_*` bygges inn ved build**, ikke ved kjøring – endring krever nytt image. `docker-compose.yml` sender `NEXT_PUBLIC_BASE_PATH` som build-arg.
- **Next.js 16 / React 19 / TypeScript 7** har breaking changes; les `node_modules/next/dist/docs/` før du antar gammel oppførsel (se `AGENTS.md`).
- **`isBeta` (`basePath === "/beta"`)** skjuler bl.a. brødsmulesti, og Ansattporten-innlogging redirecter til `/beta`.
- **To innloggingsleverandører:** GeoID (via backend, `GEOID_SESSION`) og Ansattporten (cookie `BearerToken` satt utenfra; valgt provider lagres i egen cookie). Derfor finnes både `/bff/me` og `/bff/me/geoid`.
- **Logout er POST med origin-sjekk** mot `KATALOG_ORIGIN`; feil `KATALOG_BASE_URL` gir 403.
- **Backend får `Origin` og `X-Forwarded-*`** fra `geoIdRequestHeaders` slik at OIDC/CSRF fungerer bak proxy.
- **Nedlastingsbestilling krever riktig origin:** `KATALOG_BASE_URL` må ha samme origin som backendens `PUBLIC_BASE_URL`; ellers avviser backend POST med 400 før bestillingsruten kjøres.
- **Miniatyrbilder** tillates kun fra `editor(.test).geonorge.no` (`next.config.ts` + `isAllowedThumbnailUrl`).
- **Enkelte kall i `app/api.ts` er cachet** (`"use cache"`, `cacheLife("days")`, bl.a. innsiktsgrupper) – endringer kan dukke opp med forsinkelse.
- **Mapper med `_` er private** og rutes ikke.
- **`.next/` og `tsconfig.tsbuildinfo`** er genererte filer.

## Annen dokumentasjon

- [Next.js](https://nextjs.org/docs) · [KV Designsystem](https://www.npmjs.com/package/@kv-designsystem/react) · [OpenLayers](https://openlayers.org/) · [Biome](https://biomejs.dev/)
- Legacy: [Geonorge.Kartkatalog.React](https://github.com/kartverket/Geonorge.Kartkatalog.React)
- [GeoID](https://www.kartverket.no/om-kartverket/it-tjenester/geoid)
