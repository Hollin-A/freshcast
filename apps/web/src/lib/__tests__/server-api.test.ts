import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api-client";
import { getMyBusiness, sessionCookieHeader } from "../server-api";

const incoming = vi.hoisted(() => ({ cookie: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(incoming.cookie ? { cookie: incoming.cookie } : {}),
}));

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  incoming.cookie = null;
});

describe("sessionCookieHeader", () => {
  it("keeps only the Auth.js session cookies, including chunks and the __Secure- name", () => {
    expect(
      sessionCookieHeader(
        "theme=dark; __Secure-authjs.session-token.0=a; authjs.csrf-token=x; __Secure-authjs.session-token.1=b",
      ),
    ).toBe("__Secure-authjs.session-token.0=a; __Secure-authjs.session-token.1=b");
    expect(sessionCookieHeader("authjs.session-token=t")).toBe("authjs.session-token=t");
  });

  it("is empty without a session cookie", () => {
    expect(sessionCookieHeader(null)).toBe("");
    expect(sessionCookieHeader("theme=dark")).toBe("");
  });
});

describe("getMyBusiness", () => {
  const business = { id: "biz_1", name: "Hilltop", type: "BUTCHER", locale: "en", timezone: "UTC", region: "AU-VIC" };

  it("calls the API's /me/business with the session cookie", async () => {
    incoming.cookie = "authjs.session-token=t; theme=dark";
    const fetchMock = mockFetch(200, business);

    await expect(getMyBusiness()).resolves.toEqual(business);
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:4000/me/business", {
      cache: "no-store",
      headers: { cookie: "authjs.session-token=t" },
    });
  });

  it("returns null before onboarding (403 BUSINESS_REQUIRED)", async () => {
    mockFetch(403, { status: 403, code: "BUSINESS_REQUIRED", detail: "Set up your business before using this feature." });
    await expect(getMyBusiness()).resolves.toBeNull();
  });

  it("throws other errors", async () => {
    mockFetch(401, { status: 401, code: "UNAUTHORIZED", detail: "Sign in to continue." });
    await expect(getMyBusiness()).rejects.toBeInstanceOf(ApiRequestError);
  });
});
