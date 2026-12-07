import { http, HttpResponse } from "msw";
import type { BusinessResponse } from "@freshcast/shared";
import { onboarded } from "./fixtures/onboarded";
import type { Scenario } from "./fixtures/types";

// Requests the App's Server Components send straight to the API
// (`serverApiRequest` in src/lib/server-api.ts), so the paths have no `/api`
// prefix and match any origin. The browser's `/api` calls are in handlers.ts.
// One handler per path a page reads on the server.

/** The Business's fields that the scenarios don't vary. */
export const SCENARIO_BUSINESS_DEFAULTS = {
  locale: "en",
  timezone: "Australia/Melbourne",
  region: "AU-VIC",
} as const;

export function createApiHandlers(scenario: Scenario = onboarded) {
  const { business } = scenario;

  return [
    http.get("*/me/business", () =>
      HttpResponse.json({ ...business, ...SCENARIO_BUSINESS_DEFAULTS } satisfies BusinessResponse),
    ),
  ];
}
