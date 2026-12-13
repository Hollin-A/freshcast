import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import type { BusinessResponse } from "@freshcast/shared";
import { ApiRequestError, apiRequest } from "./api-client";
import { resolveApiUrl } from "./api-switchboard";

// Page reads from the API (#36). Server Components can't use the
// switchboard's same-origin rewrites, so they call API_URL directly and
// forward the Vendor's Auth.js session cookie, which is how the API
// authenticates (ADR-023 §10). API_URL reaches the SSR runtime through
// .env.production (ADR-017).

/** Auth.js session cookies, including the `__Secure-` name and chunks (`.0`, `.1`). */
const SESSION_COOKIE = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;

/** The request's Auth.js session cookies as a Cookie header, without the others. */
export function sessionCookieHeader(cookie: string | null): string {
  if (!cookie) return "";
  return cookie
    .split(";")
    .map((part) => part.trim())
    .filter((part) => SESSION_COOKIE.test(part.slice(0, part.indexOf("="))))
    .join("; ");
}

/**
 * Calls an API path (`/me/business`, not `/api/...`) as the signed-in
 * Vendor and returns the body as-is. Errors throw `ApiRequestError`, as
 * with `apiRequest`.
 */
export async function serverApiRequest<T>(path: string, init?: Omit<RequestInit, "headers">): Promise<T> {
  const cookie = sessionCookieHeader((await headers()).get("cookie"));
  return apiRequest<T>(`${resolveApiUrl()}${path}`, {
    ...init,
    cache: "no-store",
    headers: cookie ? { cookie } : undefined,
  });
}

/**
 * The Vendor's Business, or `null` before onboarding (`403 BUSINESS_REQUIRED`).
 * Cached per request, so a layout and its page share one API call.
 */
export const getMyBusiness = cache(async (): Promise<BusinessResponse | null> => {
  try {
    return await serverApiRequest<BusinessResponse>("/me/business");
  } catch (err) {
    if (err instanceof ApiRequestError && err.code === "BUSINESS_REQUIRED") return null;
    throw err;
  }
});
