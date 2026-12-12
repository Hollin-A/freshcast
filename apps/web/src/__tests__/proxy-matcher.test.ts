// Kept apart from proxy.test.ts: Next's testing helper loads server internals
// that break the request-context logging those tests exercise.
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config } from "../proxy";

const runsOn = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("proxy matcher", () => {
  // Installing the App from the sign-in page fetches these signed out; a
  // redirect to /login would leave it with no manifest or icons.
  it.each([
    "/manifest.webmanifest",
    "/favicon.ico",
    "/apple-touch-icon.png",
    "/icons/icon-192.png",
    "/icons/icon-512-maskable.png",
    "/splash/iphone-portrait.png",
    "/logo.svg",
  ])("skips the static asset %s", (url) => {
    expect(runsOn(url)).toBe(false);
  });

  it.each(["/dashboard", "/login", "/api/sales", "/settings/products"])("runs on %s", (url) => {
    expect(runsOn(url)).toBe(true);
  });
});
