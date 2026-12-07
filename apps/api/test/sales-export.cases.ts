// Characterisation cases for the Sales CSV export (ADR-023 §2, #37).
//
// Two suites run them: the Legacy API's GET /api/sales/export
// (apps/web/src/app/api/sales/export/__tests__/route.characterisation.test.ts)
// and the API's GET /sales/export (test/sales.e2e-spec.ts). Both must give
// `expected`. This file has no imports so both apps can load it. When the
// Legacy route is deleted, its suite goes and this file stays.
//
// The Time column is `createdAt` in UTC, as the Legacy API gives on Lambda.
// Showing the Business's time zone instead is #144. Recent ICU versions put
// a narrow no-break space before AM/PM; compare through `normaliseSpaces`.

export const EXPORT_CASES = {
  timezone: "Australia/Melbourne",
  query: { from: "2026-11-15", to: "2026-11-21" },

  products: [
    { name: "Cherry tomatoes", defaultUnit: "kg" },
    { name: "Apples, Pink Lady", defaultUnit: null },
    { name: "Bread", defaultUnit: "loaves" },
    { name: "Eggs", defaultUnit: "dozen" },
  ],

  /** Saved in this order. Items keep their order inside an entry. */
  entries: [
    {
      date: "2026-11-20",
      createdAt: "2026-11-20T09:05:00.000Z",
      inputMethod: "NATURAL_LANGUAGE",
      items: [
        { product: "Cherry tomatoes", quantity: 12, unit: "kg" },
        { product: "Apples, Pink Lady", quantity: 3.5, unit: null },
      ],
    },
    {
      date: "2026-11-18",
      createdAt: "2026-11-18T22:40:00.000Z",
      inputMethod: "MANUAL",
      items: [{ product: "Bread", quantity: 4, unit: "loaves" }],
    },
    {
      // Same date as the first entry, saved earlier, so it comes first.
      date: "2026-11-20",
      createdAt: "2026-11-20T01:00:00.000Z",
      inputMethod: "MANUAL",
      items: [{ product: "Eggs", quantity: 2, unit: "dozen" }],
    },
    {
      // Before `query.from`: left out.
      date: "2026-11-10",
      createdAt: "2026-11-10T03:00:00.000Z",
      inputMethod: "MANUAL",
      items: [{ product: "Bread", quantity: 9, unit: null }],
    },
  ],

  expected: {
    contentDisposition: 'attachment; filename="freshcast-sales-2026-11-15-to-2026-11-21.csv"',
    // Joined with "\n", with no newline at the end.
    lines: [
      "Date,Time,Product,Quantity,Unit,Input Method",
      "2026-11-18,10:40 PM,Bread,4,loaves,Manual",
      "2026-11-20,01:00 AM,Eggs,2,dozen,Manual",
      "2026-11-20,09:05 AM,Cherry tomatoes,12,kg,NL",
      '2026-11-20,09:05 AM,"Apples, Pink Lady",3.5,,NL',
    ],
  },
} as const;

/** Treats the no-break spaces ICU puts before AM/PM as plain spaces. */
export function normaliseSpaces(csv: string): string {
  return csv.replace(/[\u00a0\u202f]/g, " ");
}
