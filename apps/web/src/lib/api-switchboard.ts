/**
 * The migration switchboard (ADR-020 D2, ADR-023 §3): the `/api/*` paths the
 * App forwards to the API instead of a Legacy API route. Adding an entry is a
 * slice's switch step, and removing it rolls the slice back while its Legacy
 * route still exists.
 *
 * `next.config.ts` turns these into `beforeFiles` rewrites, so an entry wins
 * over a Legacy route at the same path. The browser keeps calling same-origin
 * `/api/...`, which is what lets the host-only Auth.js cookie reach the API.
 *
 * No imports: `next.config.ts` loads this file.
 */
export const API_SWITCHBOARD = [
  // #35: liveness and readiness (ADR-023 §7). Switched and deleted in one
  // change because the App never called it, so rollback reverts PR #189.
  { source: "/api/health/:path*", destination: "/health/:path*" },
  // #36: GET and POST /products, PATCH /products/:id. The Legacy route is
  // deleted, so rollback reverts that deletion with this entry.
  { source: "/api/products/:path*", destination: "/products/:path*" },
  // #36: GET and POST /me/business. The Legacy route is deleted, so
  // rollback reverts that deletion with this entry.
  { source: "/api/business", destination: "/me/business" },
  // #36: DELETE /me. The Legacy route is deleted, so rollback reverts
  // that deletion with this entry.
  { source: "/api/account", destination: "/me" },
  // #37 and #38: GET and POST /sales, GET /sales/export, DELETE
  // /sales/:id and POST /sales/parse. The Legacy routes are deleted, so
  // rollback reverts those deletions with this entry.
  { source: "/api/sales/:path*", destination: "/sales/:path*" },
  // #39: GET /dashboard. The Legacy dashboard, insights and predictions
  // routes are deleted, so rollback reverts those deletions with this entry.
  { source: "/api/dashboard", destination: "/dashboard" },
] as const;

/** Where `pnpm dev` runs the API (`PORT` default in apps/api). */
const LOCAL_API_URL = "http://localhost:4000";

/**
 * The API origin the rewrites point at, from `API_URL`.
 *
 * Rewrites are fixed when the App builds, so a production build without
 * `API_URL` fails here rather than shipping rewrites to localhost.
 */
export function resolveApiUrl(env: Record<string, string | undefined> = process.env): string {
  const value = env.API_URL || (env.NODE_ENV === "production" ? undefined : LOCAL_API_URL);
  if (!value) {
    throw new Error(
      "API_URL is required for production builds: the App's /api/* rewrites point at it. See docs/ARCHITECTURE.md §5."
    );
  }

  const url = new URL(value);
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`API_URL must be an origin with no path, such as https://api.freshcast.site (got ${value})`);
  }
  return url.origin;
}

/** The switchboard as Next.js rewrites to `apiUrl`. */
export function apiRewrites(apiUrl: string) {
  return API_SWITCHBOARD.map(({ source, destination }) => ({
    source,
    destination: `${apiUrl}${destination}`,
  }));
}
