import type { NextConfig } from "next";
import createMDX from "@next/mdx";

// Next 16 runs Turbopack for both `next dev` and `next build`, so a `webpack()`
// hook here is never executed. This file used to carry one that set
// `resolve.fallback.zlib = false` on the server — dead twice over: Turbopack
// ignored it, and nothing in the app bundle imports zlib any more
// (`src/lib/hypixel/nbt.ts` decompresses with `pako`; the only `zlib` import
// left is in `scripts/`, which tsx runs directly and Next never bundles).
//
// Leaving it in place meant dev and build straddled two bundlers' config, which
// is worth avoiding even when it happens to work. If bundler config is ever
// needed again, use the `turbopack` key — see
// node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/turbopack.md
const nextConfig: NextConfig = {
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "mc-heads.net" }],
  },
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
