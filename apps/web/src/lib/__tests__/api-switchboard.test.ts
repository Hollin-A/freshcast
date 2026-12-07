import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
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

  // Matched with Next's own rewrite matcher, so the regex in the :id entry
  // is checked as Next reads it.
  describe("sales (#37)", () => {
    const rewrites = apiRewrites("https://api.freshcast.site");
    const destinationOf = (path: string) => {
      for (const { source, destination } of rewrites) {
        const params = getPathMatch(source)(path);
        if (params) return destination.replace(/:(\w+)/g, (_, name: string) => String(params[name]));
      }
      return undefined;
    };

    it("sends /api/sales to the API's /sales", () => {
      expect(destinationOf("/api/sales")).toBe("https://api.freshcast.site/sales");
    });

    it("sends /api/sales/export to the API's /sales/export", () => {
      expect(destinationOf("/api/sales/export")).toBe("https://api.freshcast.site/sales/export");
    });

    it("sends /api/sales/:id to the API's /sales/:id", () => {
      expect(destinationOf("/api/sales/entry_1")).toBe("https://api.freshcast.site/sales/entry_1");
    });

    it("keeps /api/sales/parse on the Legacy API until #38", () => {
      expect(destinationOf("/api/sales/parse")).toBeUndefined();
    });
  });
});
