"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import type { CreateSalesBody, Page, ParseSalesResponse, SalesEntryResponse } from "@freshcast/shared";

// Every call goes to the API's /sales through the switchboard: list, save
// and delete since #37, parse since #38.

/** A Sales entry as the API sends it: `date` is YYYY-MM-DD, unset fields are omitted. */
export type SalesEntry = SalesEntryResponse;

export function useSalesList(from?: string, to?: string) {
  return useQuery<{ entries: SalesEntry[]; total: number }>({
    queryKey: ["sales", { from, to }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const { items, meta } = await apiRequest<Page<SalesEntry>>(`/api/sales?${params}`, undefined, {
        fallbackMessage: "Failed to fetch sales",
      });
      return { entries: items, total: meta.total };
    },
  });
}

export function useParseSales() {
  return useMutation<ParseSalesResponse, Error, string>({
    mutationFn: (text: string) =>
      apiRequest<ParseSalesResponse>(
        "/api/sales/parse",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        },
        { fallbackMessage: "Failed to parse input" }
      ),
  });
}

export function useSaveSales() {
  const queryClient = useQueryClient();
  return useMutation({
    // A date after the Business's today is 422 DATE_IN_FUTURE; its message is the API's `detail`.
    mutationFn: async (data: CreateSalesBody) => {
      return apiRequest<SalesEntry>(
        "/api/sales",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
        { fallbackMessage: "Failed to save sales" }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useDeleteSales() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      // 204 with no body.
      return apiRequest<void>(
        `/api/sales/${encodeURIComponent(id)}`,
        { method: "DELETE" },
        { fallbackMessage: "Failed to delete entry" }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}
