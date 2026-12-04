import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, apiFetchWithMeta, apiRequest, ApiRequestError } from "../api-client";

function mockFetch(status: number, body: unknown, asJson = true) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: asJson ? async () => body : async () => { throw new SyntaxError("not json"); },
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("returns the envelope's data on success", async () => {
    mockFetch(200, { data: { id: "p1", name: "Eggs" } });
    await expect(apiFetch("/api/sales")).resolves.toEqual({ id: "p1", name: "Eggs" });
  });

  it("passes the request through to fetch", async () => {
    const fetchMock = mockFetch(201, { data: null });
    const init = { method: "POST", body: "{}" };
    await apiFetch("/api/sales", init);
    expect(fetchMock).toHaveBeenCalledWith("/api/sales", init);
  });

  it("throws ApiRequestError with the envelope's error fields", async () => {
    mockFetch(409, {
      error: { code: "CONFLICT", message: "Product with this name already exists", details: { name: "Eggs" } },
    });
    const err = await apiFetch("/api/sales").catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({
      message: "Product with this name already exists",
      status: 409,
      code: "CONFLICT",
      details: { name: "Eggs" },
    });
  });

  it("uses the fallback message when the error body has none", async () => {
    mockFetch(500, { error: { code: "INTERNAL_ERROR", message: "" } });
    await expect(
      apiFetch("/api/dashboard", undefined, { fallbackMessage: "Failed to fetch dashboard" })
    ).rejects.toThrow("Failed to fetch dashboard");
  });

  it("handles non-JSON error responses", async () => {
    mockFetch(502, null, false);
    const err = await apiFetch("/api/chat").catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({ status: 502, message: "Request failed (502)" });
  });
});

describe("apiFetchWithMeta", () => {
  it("returns data and meta", async () => {
    mockFetch(200, { data: [{ id: "s1" }], meta: { total: 1, limit: 50, offset: 0 } });
    await expect(apiFetchWithMeta("/api/sales")).resolves.toEqual({
      data: [{ id: "s1" }],
      meta: { total: 1, limit: 50, offset: 0 },
    });
  });
});

describe("apiRequest", () => {
  it("returns the resource as the API sends it", async () => {
    mockFetch(200, [{ id: "p1", name: "Eggs" }]);
    await expect(apiRequest("/api/products")).resolves.toEqual([{ id: "p1", name: "Eggs" }]);
  });

  it("returns undefined for 204 without reading a body", async () => {
    mockFetch(204, null, false);
    await expect(apiRequest("/api/me", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("throws ApiRequestError with the Problem Details' detail and code", async () => {
    mockFetch(409, {
      type: "https://api.freshcast.site/problems/conflict",
      title: "Conflict",
      status: 409,
      detail: "A Product with this name already exists",
      code: "CONFLICT",
    });
    const err = await apiRequest("/api/products").catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({
      message: "A Product with this name already exists",
      status: 409,
      code: "CONFLICT",
      details: undefined,
    });
  });

  it("puts a validation error's field messages in details.errors", async () => {
    mockFetch(400, {
      type: "https://api.freshcast.site/problems/validation-error",
      title: "Validation error",
      status: 400,
      detail: "Invalid request body",
      code: "VALIDATION_ERROR",
      errors: { name: ["Too small: expected string to have >=1 characters"] },
    });
    const err = await apiRequest("/api/products").catch((e) => e);
    expect(err).toMatchObject({
      code: "VALIDATION_ERROR",
      details: { errors: { name: ["Too small: expected string to have >=1 characters"] } },
    });
  });

  it("reads the App proxy's Legacy 401 for a missing session", async () => {
    mockFetch(401, { error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    const err = await apiRequest("/api/products").catch((e) => e);
    expect(err).toMatchObject({ status: 401, code: "UNAUTHORIZED", message: "Authentication required" });
  });

  it("uses the fallback message for a non-JSON error", async () => {
    mockFetch(502, null, false);
    await expect(
      apiRequest("/api/products", undefined, { fallbackMessage: "Failed to fetch products" })
    ).rejects.toThrow("Failed to fetch products");
  });
});
