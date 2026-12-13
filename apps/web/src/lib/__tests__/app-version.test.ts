import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it } from "vitest";
import { resolveAppVersion, VERSION_HEADER, versionHeaders } from "../app-version";

describe("resolveAppVersion", () => {
  it("uses APP_VERSION, the commit Amplify builds", () => {
    expect(resolveAppVersion({ APP_VERSION: "a99d8f4c" }, "1.2.0")).toBe("a99d8f4c");
  });

  it("falls back when APP_VERSION is unset or blank", () => {
    expect(resolveAppVersion({}, "1.2.0")).toBe("1.2.0");
    expect(resolveAppVersion({ APP_VERSION: " " }, "1.2.0")).toBe("1.2.0");
  });
});

describe("versionHeaders", () => {
  const [rule] = versionHeaders("a99d8f4c");

  it("sends the version header", () => {
    expect(rule.headers).toEqual([{ key: VERSION_HEADER, value: "a99d8f4c" }]);
  });

  // The smoke check reads it from /login and the probes are route handlers.
  it.each(["/", "/login", "/api/auth/csrf", "/api/health/live"])("matches %s", (path) => {
    expect(getPathMatch(rule.source)(path)).not.toBe(false);
  });
});
