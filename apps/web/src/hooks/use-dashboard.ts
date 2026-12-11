"use client";

import { useQuery } from "@tanstack/react-query";
import type { Dashboard } from "@freshcast/shared";
import { apiRequest } from "@/lib/api-client";

// The Home screen in one read, from the API's GET /dashboard through the
// switchboard (#39).

export type DashboardData = Dashboard;

export function useDashboard() {
  return useQuery<Dashboard>({
    queryKey: ["dashboard"],
    queryFn: () =>
      apiRequest<Dashboard>("/api/dashboard", undefined, {
        fallbackMessage: "Failed to fetch dashboard",
      }),
  });
}
