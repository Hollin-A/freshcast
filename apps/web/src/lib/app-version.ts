/**
 * The App's version on every response, which the post-deploy smoke check
 * (`.github/workflows/smoke-web.yml`, #83) polls until it equals the commit
 * just pushed to `main`.
 *
 * `next.config.ts` reads `APP_VERSION` at build time, where `amplify.yml`
 * sets it to the commit being built, and bakes the header into the routes
 * manifest. The value never reaches the client bundle (ADR-017).
 *
 * No imports: `next.config.ts` loads this file.
 */
export const VERSION_HEADER = "X-Freshcast-Version";

/** `APP_VERSION` when the build sets it, as on Amplify, else `fallback`. */
export function resolveAppVersion(env: Record<string, string | undefined>, fallback: string): string {
  return env.APP_VERSION?.trim() || fallback;
}

/** The `headers()` rule that sends `version` on every response. */
export function versionHeaders(version: string) {
  return [{ source: "/:path*", headers: [{ key: VERSION_HEADER, value: version }] }];
}
