import { describe, expect, it } from "vitest";
import { apiRewrites, resolveApiUrl } from "../api-switchboard";

describe("resolveApiUrl", () => {
  it("uses API_URL as an origin", () => {
    expect(resolveApiUrl({ API_URL: "https://api.freshcast.site/", NODE_ENV: "production" })).toBe(
      "https://api.freshcast.site"
    );
  });

  it("falls back to the local API outside production builds", () => {
    expect(resolveApiUrl({ NODE_ENV: "development" })).toBe("http://localhost:4000");
  });

  it("fails a production build without API_URL", () => {
    expect(() => resolveApiUrl({ NODE_ENV: "production" })).toThrow(/API_URL is required/);
    expect(() => resolveApiUrl({ API_URL: "", NODE_ENV: "production" })).toThrow(/API_URL is required/);
  });

  it("rejects an API_URL with a path", () => {
    expect(() => resolveApiUrl({ API_URL: "https://api.freshcast.site/v1" })).toThrow(/must be an origin/);
  });
});

describe("apiRewrites", () => {
  it("sends /api/health/* to the API's /health/*", () => {
    expect(apiRewrites("https://api.freshcast.site")).toContainEqual({
      source: "/api/health/:path*",
      destination: "https://api.freshcast.site/health/:path*",
    });
  });

  it("sends /api/products and /api/products/:id to the API's /products", () => {
    expect(apiRewrites("https://api.freshcast.site")).toContainEqual({
      source: "/api/products/:path*",
      destination: "https://api.freshcast.site/products/:path*",
    });
  });

  it("sends /api/business to the API's /me/business", () => {
    expect(apiRewrites("https://api.freshcast.site")).toContainEqual({
      source: "/api/business",
      destination: "https://api.freshcast.site/me/business",
    });
  });

  it("sends /api/account to the API's /me", () => {
    expect(apiRewrites("https://api.freshcast.site")).toContainEqual({
      source: "/api/account",
      destination: "https://api.freshcast.site/me",
    });
  });
});
