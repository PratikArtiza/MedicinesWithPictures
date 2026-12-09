import type { NextConfig } from "next";

/**
 * Build modes
 *   default                  full app (UI + API routes), `npm run build && npm start`
 *   NEXT_OUTPUT=standalone   self-contained server for Docker / on-premise
 *   NEXT_OUTPUT=export       static demo for GitHub Pages (no API routes, no AI;
 *                            see .github/workflows/pages.yml)
 */
const mode = process.env.NEXT_OUTPUT;
const isStaticExport = mode === "export";

const nextConfig: NextConfig = {
  // Cache Components is not supported with static exports yet.
  cacheComponents: !isStaticExport,
  partialPrefetching: !isStaticExport,
  output: isStaticExport ? "export" : mode === "standalone" ? "standalone" : undefined,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
