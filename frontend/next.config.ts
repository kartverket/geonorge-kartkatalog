import type { NextConfig } from "next";

const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
// Muliggjør at vi eks. kan sette basePath til / i workflow_dispatch eller andre miljøer.
// Next godtar ikke "/" som basePath, men vi ønsker å sette / som rot i workflow dispatch.
const basePath = rawBasePath === "/" ? "" : rawBasePath;
const displayFullUrl = process.env.NEXT_PUBLIC_DISPLAY_FULL_URL === "true";

// Regex for å matche metadata-id-er, som skal redirectes dersom brukere bruker "gamle" lenker
// Metadata-id, eventuelt med prefiks som "no.met:" foran UUID-en.
// Vi har 221 datasett som har prefiks foran uuid'en. Stort sett fra met, men også fra niva.
const UUID_ID =
  "(?:[a-zA-Z0-9._-]+:)?[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
// Vi har 7 datasett som har det Claude antar er ArcGIS Hub-id. Det er "uuid'er" uten bindestreker + "_<lagindeks>", f.eks. "c0964ef04a5442f38a814f4b5fe44c59_0".
const ARCGIS_HUB_ID = "[0-9a-fA-F]{32}_[0-9]+";
const METADATA_ID = `(?:${UUID_ID}|${ARCGIS_HUB_ID})`;

const nextConfig: NextConfig = {
  basePath,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "editor.geonorge.no",
        pathname: "/thumbnails/**",
      },
      {
        protocol: "https",
        hostname: "editor.test.geonorge.no",
        pathname: "/thumbnails/**",
      },
    ],
  },
  output: "standalone",
  typedRoutes: true,
  reactCompiler: true,
  logging: {
    fetches: {
      fullUrl: displayFullUrl,
    },
  },
  async redirects() {
    return [
      // Gamle lenker: /metadata/<tittel>/<id> -> /no/metadata/<id>.
      // Går direkte til locale, siden proxy-matcheren hopper over id-er med punktum.
      {
        source: `/metadata/:slug/:id(${METADATA_ID})`,
        destination: "/no/metadata/:id",
        statusCode: 301,
      },
      // Gamle søkelenker: /metadata?text=... -> /?text=... (query bevares automatisk).
      {
        source: "/metadata/:path*",
        has: [{ type: "query", key: "text" }],
        destination: "/:path*",
        statusCode: 301,
      },
      // Gammel kartkatalog vil kjøre under /old, men link i webcomponents går til kartkatalog.geonorge.no/kart
      // Redirecter i next for å treffe gammel katalog
      {
        source: "/kart/:path*",
        destination: "/old/kart/:path*",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
