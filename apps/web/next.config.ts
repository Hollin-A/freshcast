import { readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { withSentryConfig } from "@sentry/nextjs";
import { apiRewrites, resolveApiUrl } from "./src/lib/api-switchboard";
import { resolveAppVersion, versionHeaders } from "./src/lib/app-version";

const packageVersion: string = JSON.parse(
  readFileSync(path.join(import.meta.dirname, "package.json"), "utf8")
).version;

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  // Monorepo: trace dependencies from the repo root, where pnpm installs the
  // shared node_modules, so the standalone output includes them.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // No `env` block by design. Per ADR-017, runtime env vars (secrets and
  // non-secrets) reach SSR via amplify.yml writing .env.production before
  // `next build`. Listing values here would inline them into the client
  // JavaScript bundle regardless of NEXT_PUBLIC_ semantics.
  // See docs/adr/017-next-config-no-env.md.
  //
  // The migration switchboard: `/api/*` paths served by the API. API_URL is
  // read here at build time and never reaches the client bundle.
  async rewrites() {
    return {
      beforeFiles: apiRewrites(resolveApiUrl()),
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      // X-Freshcast-Version: the commit Amplify built, for the post-deploy
      // smoke check. Fixed at build time, like the rewrites.
      ...versionHeaders(resolveAppVersion(process.env, packageVersion)),
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
        ],
      },
    ];
  },
};

export default withSentryConfig(withNextIntl(nextConfig), {
  silent: true,
  disableLogger: true,
});
