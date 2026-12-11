import { FIXTURE_TODAY, fixtureDate, type Scenario } from "./types";

// A business that finished onboarding but has logged no sales yet.

export const empty: Scenario = {
  business: { id: "biz_empty", name: "Corner Cafe", type: "CAFE" },
  products: [
    { id: "prod_flatwhite", name: "Flat white", isActive: true },
    { id: "prod_croissant", name: "Croissant", isActive: true },
  ],
  sales: [],
  dayForecast: null,
  dashboard: {
    totalEntries: 0,
    today: { date: FIXTURE_TODAY, totalQuantity: 0, items: [] },
    week: {
      totalQuantity: 0,
      previousWeekQuantity: 0,
      changePercent: 0,
      days: Array.from({ length: 7 }, (_, i) => ({ date: fixtureDate(i - 6), quantity: 0 })),
    },
    topProducts: [],
    insights: [],
    insightsGeneratedAt: `${FIXTURE_TODAY}T09:00:00.000Z`,
  },
};
