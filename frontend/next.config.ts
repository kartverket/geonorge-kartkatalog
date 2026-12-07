import type { NextConfig } from "next";

const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
// Muliggjør at vi eks. kan sette basePath til / i workflow_dispatch eller andre miljøer.
// Next godtar ikke "/" som basePath, men vi ønsker å sette / som rot i workflow dispatch.
const basePath = rawBasePath === "/" ? "" : rawBasePath;
const displayFullUrl = process.env.NEXT_PUBLIC_DISPLAY_FULL_URL === "true";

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
};

export default nextConfig;
