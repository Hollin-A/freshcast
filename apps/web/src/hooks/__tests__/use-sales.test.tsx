import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { http } from "msw";
import { describe, expect, it } from "vitest";
import { ApiRequestError } from "@/lib/api-client";
import { FIXTURE_TODAY, fixtureDate } from "@/test/msw/fixtures/types";
import { problem } from "@/test/msw/problem";
import { server } from "@/test/msw/server";
import { useParseSales, useSaveSales } from "../use-sales";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const items = [{ productId: "prod_lamb", quantity: 3, unit: "kg" }];

describe("useSaveSales", () => {
  it("returns the API's Sales entry with a YYYY-MM-DD date", async () => {
    const { result } = renderHook(() => useSaveSales(), { wrapper });

    const entry = await result.current.mutateAsync({ date: FIXTURE_TODAY, inputMethod: "MANUAL", items });

    expect(entry).toMatchObject({ date: FIXTURE_TODAY, items: [{ quantity: 3, unit: "kg" }] });
  });

  it("rejects a date after the Business's today with the API's detail", async () => {
    const { result } = renderHook(() => useSaveSales(), { wrapper });

    const error = await result.current
      .mutateAsync({ date: fixtureDate(1), inputMethod: "MANUAL", items })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 422, code: "DATE_IN_FUTURE", message: "The date can't be after today." });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useParseSales", () => {
  it("returns the API's parsed lines, unwrapped", async () => {
    const { result } = renderHook(() => useParseSales(), { wrapper });

    const parsed = await result.current.mutateAsync("sold 12 lamb chops");

    expect(parsed).toEqual({
      parsed: [expect.objectContaining({ product: "Lamb chops", productId: "prod_lamb", matched: true })],
      unmatched: [],
      parseMethod: "rule-based",
    });
  });

  it("rejects with the API's rate-limit problem", async () => {
    server.use(
      http.post("/api/sales/parse", () => problem(429, "RATE_LIMITED", "Too many requests. Retry later."))
    );
    const { result } = renderHook(() => useParseSales(), { wrapper });

    const error = await result.current.mutateAsync("sold 12 lamb chops").catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 429, code: "RATE_LIMITED", message: "Too many requests. Retry later." });
  });
});
