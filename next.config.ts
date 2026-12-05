import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Share-image routes read the Geist font files at request time.
  outputFileTracingIncludes: {
    "/opengraph-image": ["./src/lib/og/*.ttf"],
    "/apps/[slug]/opengraph-image": ["./src/lib/og/*.ttf"],
    "/g/[guideId]/opengraph-image": ["./src/lib/og/*.ttf"],
  },
};

export default nextConfig;
