// Characterisation cases for the Product list's 7-day figures (ADR-023 §2).
//
// Two suites run them: the Legacy API's `getProductDailyHistory`
// (apps/web/src/services/__tests__/product-daily-history.characterisation.test.ts)
// and the API's GET /products (test/products.e2e-spec.ts). Both must give
// `expected`. This file has no imports so both apps can load it. When the
// Legacy route is deleted (#36), its suite goes and this file stays.

export const TREND_CASES = {
  timezone: "Australia/Melbourne",
  /** 00:30 on 2026-11-22 in Melbourne, still the 21st in UTC. */
  now: "2026-11-21T13:30:00.000Z",
  // This window: 2026-11-16 to 2026-11-22. The window before: 2026-11-09 to 2026-11-15.

  products: [
    { name: "Eggs", defaultUnit: "dozen", isActive: true },
    { name: "Bread", defaultUnit: "loaves", isActive: true },
    { name: "Milk", defaultUnit: "liters", isActive: true },
    { name: "Flour", defaultUnit: "kg", isActive: true },
    { name: "Beef mince", defaultUnit: "kg", isActive: true },
    { name: "Tiny", defaultUnit: null, isActive: true },
    { name: "Plums", defaultUnit: "kg", isActive: false },
    { name: "Old stock", defaultUnit: null, isActive: false },
  ],

  /** Each item is a Sales entry of one Sales item. Several on one date add up. */
  sales: [
    // Eggs: 35 this window (two entries on the 18th), 28 the window before.
    { date: "2026-11-16", product: "Eggs", quantity: 10 },
    { date: "2026-11-18", product: "Eggs", quantity: 12 },
    { date: "2026-11-18", product: "Eggs", quantity: 8 },
    { date: "2026-11-22", product: "Eggs", quantity: 5 },
    { date: "2026-11-10", product: "Eggs", quantity: 20 },
    { date: "2026-11-15", product: "Eggs", quantity: 8 },
    // Bread: only the window before.
    { date: "2026-11-09", product: "Bread", quantity: 6 },
    // Milk: only this window; tomorrow's entry is ignored.
    { date: "2026-11-20", product: "Milk", quantity: 7 },
    { date: "2026-11-23", product: "Milk", quantity: 100 },
    // Beef mince: each day rounds to 1 decimal before the window adds up
    // (1.24 + 0.03 → 1.3, 2.26 → 2.3); the window before isn't rounded.
    { date: "2026-11-17", product: "Beef mince", quantity: 1.24 },
    { date: "2026-11-17", product: "Beef mince", quantity: 0.03 },
    { date: "2026-11-19", product: "Beef mince", quantity: 2.26 },
    { date: "2026-11-12", product: "Beef mince", quantity: 4 },
    // Tiny: its only day rounds to 0, so it counts as not sold.
    { date: "2026-11-21", product: "Tiny", quantity: 0.04 },
    // Plums: inactive, but still has figures.
    { date: "2026-11-21", product: "Plums", quantity: 14 },
    // Old stock: sold before both windows.
    { date: "2026-11-08", product: "Old stock", quantity: 50 },
  ],

  /** By Product name; null when the Product has no figures. */
  expected: {
    Eggs: { avgPerDay: 5, trend: 25 },
    Bread: { avgPerDay: 0, trend: -100 },
    Milk: { avgPerDay: 1, trend: 0 },
    Flour: null,
    "Beef mince": { avgPerDay: 0.5, trend: -10 },
    Tiny: null,
    Plums: { avgPerDay: 2, trend: 0 },
    "Old stock": null,
  },
} as const;

export type TrendCaseProductName = (typeof TREND_CASES)["products"][number]["name"];
