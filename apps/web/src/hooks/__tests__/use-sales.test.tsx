import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { ApiRequestError } from "@/lib/api-client";
import { FIXTURE_TODAY, fixtureDate } from "@/test/msw/fixtures/types";
import { useSaveSales } from "../use-sales";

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
