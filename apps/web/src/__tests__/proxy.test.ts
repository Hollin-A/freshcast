import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "../proxy";

const anonymous = (path: string) => proxy(new NextRequest(`https://freshcast.site${path}`));

describe("proxy", () => {
  it.each(["/api/health/live", "/api/health/ready"])("lets an anonymous %s through to the API", (path) => {
    const response = anonymous(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });

  it("still rejects an anonymous request to another API route", () => {
    expect(anonymous("/api/sales").status).toBe(401);
  });

  it("does not treat a path that only starts with /api/health as public", () => {
    expect(anonymous("/api/healthz").status).toBe(401);
  });

  it("rejects an anonymous request to the deleted bare /api/health", () => {
    expect(anonymous("/api/health").status).toBe(401);
  });
});
