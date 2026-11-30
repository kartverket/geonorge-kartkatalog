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
│   ├── page.tsx            Søkeside
│   ├── metadata/[uuid]/    Detaljside (+ dekningskart)
│   ├── nedlasting/         Nedlastingsbestilling
│   ├── bff/                Route handlers (proxy mot backend og nedlastings-API)
│   ├── api.ts              Server-side klient mot backend
│   └── _components/        Route-nære komponenter (private mapper)
├── components/             Gjenbrukbare komponenter (Header, Footer, AuthProvider …)
├── lib/                    Hjelpere, Zod-skjemaer (`schemas/`), typer
└── posthog/                Analyseoppsett
```

Arbeidsregler og konvensjoner (serverkomponenter først, CSS Modules, breakpoints) står i `AGENTS.md`.

## Ruter

| Rute                            | Beskrivelse                                     |
| ------------------------------- | ----------------------------------------------- |
| `/`                             | Søk med fasetter, sortering, kort-/listevisning |
| `/metadata/[uuid]`              | Detaljvisning av metadata                       |
| `/metadata/[uuid]/dekningskart` | Dekningskart                                    |
| `/nedlasting`                   | Nedlastingsbestilling (stegvis)                 |

## BFF-endepunkt (`/bff/*`)

Klientkomponenter bruker `bffPath` (`${basePath}/bff`) i stedet for å kalle backend direkte.

| Endepunkt                             | Backend-kall                                                         | Brukes av                     |
| ------------------------------------- | -------------------------------------------------------------------- | ----------------------------- |
| `GET /bff/search`                     | `GET /api/search`                                                    | Autocomplete i søkefeltet     |
| `GET /bff/metadata/[uuid]`            | `GET /metadata/{uuid}`                                               | Nedlastingssiden              |
| `GET /bff/download/options/[uuid]`    | Nedlastings-API (capabilities, områder)                              | Nedlastingssiden              |
| `POST /bff/download/order-restricted` | Samme som `/bff/download/order` (krever Ansattporten via ztoperator) | Ansattporten-/mock-brukere    |
| `POST /bff/download/order`            | Nedlastings-API (bestilling)                                         | Nedlastingssiden              |
| `GET /bff/me/geoid`                   | `GET /api/me/geoid`                                                  | `AuthProvider`                |
| `GET /bff/me`                         | – (leser autorisasjonsheader)                                        | `AuthProvider` (Ansattporten) |
| `GET /bff/auth/geoid/login`           | `GET /auth/geoid/login`                                              | Innloggingsknapp i header     |
| `GET /bff/auth/geoid/callback`        | OIDC-callback                                                        | GeoID (redirect-URI)          |
| `POST /bff/auth/logout`               | `GET /auth/geoid/logout` (eller Ansattporten)                        | Profilmeny                    |
| `GET /bff/auth/ansattporten/login`    | – (setter provider-cookie, redirect)                                 | Innloggingsknapp i header     |

Serverkomponenter kaller backend direkte via `src/app/api.ts` (søk, metadata, linked-distributions, produktark, produktspesifikasjon, tegneregler). Innsiktsgrupper hentes fra registeret.

### Nedlasting

Bestilling og nedlasting går direkte fra Next-serveren mot nedlastings-API-et (`src/lib/download`), ikke via backend:

- **API-versjon**: v4 finnes kun hos Geonorge og brukes for Ansattporten-brukere mot egne nedlastings-API-er (origins i `ALLOWED_DOWNLOAD_CLIENTS`). Alle andre (GeoID, anonyme og andre virksomheters nedlastings-API-er) bruker v3-kontrakten (uversjonerte stier går til v3).
- **Endepunkter**: kun første capabilities-kall bestemmes av oss. I v3 brukes `capabilitiesUrl` fra metadata + uuid; i v4 hardkodes `{origin}/api/v4/datasets/{uuid}/capabilities`. Områdekodeliste og bestillingsendepunkt hentes deretter fra lenkene (`rel`) i capabilities-svaret, i begge versjoner.
- **Token**: Ansattporten-tokenet kommer i `Authorization`-headeren fra ztoperator. Ansattporten- og mock-brukere bestiller via `/bff/download/order-restricted` (samme handler som `/bff/download/order`), som står i ztoperators `authRules`; `/bff/download/order` er åpen for anonyme og GeoID-brukere. GeoID-tokenet hentes fra backend (`GET /internal/auth/geoid/token`) med sesjonscookien. Token hentes kun når bestillingen inneholder begrensede datasett, og sendes aldri til nettleseren.
- **Nedlastingslenker** i bestillingssvaret sendes uendret til nettleseren; innloggingen mot nedlastings-API-et (SSO) håndterer tilgang til begrensede filer.

## Miljøvariabler

Kopier `.env.example` → `.env.local`.

| Variabel                                                                     | Beskrivelse                                                                                                                                |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `API_BASE`                                                                   | URL til backend, f.eks. `http://localhost:8080`                                                                                            |
| `KATALOG_BASE_URL`                                                           | Offentlig URL for frontend (origin-sjekk og `X-Forwarded-*`)                                                                               |
| `REGISTER_BASE_URL`                                                          | Register                                                                                                                                   |
| `DOWNLOAD_API_V4_BASE_URL`, `NEXT_PUBLIC_MOCK_AUTH_ENABLED`, `AUTH_BASE_URL` | Kun lokalt: lokalt nedlastings-API for v4 og mock-innlogging (se README)                                                                   |
| `ALLOWED_DOWNLOAD_CLIENTS`                                                   | Valgfri, kommaseparert liste med HTTPS-origins som kan motta brukerens token ved begrensede nedlastinger. Tom liste: kun åpne nedlastinger |
| `GEONETWORK_BASE_URL`                                                        | Lenke til CSW-visning                                                                                                                      |
| `EDITOR_BASE_URL`                                                            | Lenke til metadataeditor                                                                                                                   |
| `SITE_URL`                                                                   | Brukes i strukturert data (SEO) på detaljsiden                                                                                             |
| `NEXT_PUBLIC_BASE_PATH`                                                      | Base path, f.eks. `/beta` – **bygges inn ved build**                                                                                       |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST`              | PostHog (bygges inn ved build)                                                                                                             |
| `NEXT_PUBLIC_DISPLAY_FULL_URL`                                               | Full fetch-URL i Next-logging (debug)                                                                                                      |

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
