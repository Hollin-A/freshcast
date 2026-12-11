// Characterisation cases for the dashboard (ADR-023 §2): its sales figures,
// Next-day and Week-ahead forecasts, and Insights.
//
// Two suites run them: the Legacy API's GET /api/dashboard
// (apps/web/src/app/api/dashboard/__tests__/route.characterisation.test.ts)
// and the API's GET /dashboard (test/dashboard.e2e-spec.ts). Both map their
// response to the shape of `expected` and must give it. This file has no
// imports so both apps can load it. When the Legacy route is deleted (#39),
// its suite goes and this file stays.

export const DASHBOARD_CASES = {
  timezone: "Australia/Melbourne",
  region: "AU-VIC",
  /**
   * 13:00 on Wednesday 2026-12-23 in Melbourne, the same date in UTC. The
   * Legacy forecast's 60-day window follows the server's UTC date; #144
   * tests the times where the two dates differ.
   */
  now: "2026-12-23T02:00:00.000Z",
  // This week: 2026-12-17 to 2026-12-23. The week before: 2026-12-10 to 2026-12-16.
  // Tomorrow is Christmas Eve (pre-holiday, ×1.2). The forecast history
  // starts at 2026-10-25, 59 days before today.

  /** In creation order. */
  products: [
    { name: "Eggs", defaultUnit: "dozen", isActive: true },
    { name: "Bread", defaultUnit: "loaves", isActive: true },
    { name: "Milk", defaultUnit: "liters", isActive: true },
    { name: "Flour", defaultUnit: "kg", isActive: true },
    { name: "Plums", defaultUnit: "kg", isActive: false },
  ],

  /** Sales entries in creation order; `unit` is set only where the Vendor chose one. */
  entries: [
    // Milk: the 24th is outside the forecast history, the 25th inside it.
    { date: "2026-10-24", items: [{ product: "Milk", quantity: 40 }] },
    { date: "2026-10-25", items: [{ product: "Milk", quantity: 10 }] },
    // Eggs: five Thursdays, so the same-weekday average takes the latest four.
    { date: "2026-11-19", items: [{ product: "Eggs", quantity: 20 }] },
    { date: "2026-11-26", items: [{ product: "Eggs", quantity: 24 }] },
    { date: "2026-12-03", items: [{ product: "Eggs", quantity: 22 }] },
    { date: "2026-12-10", items: [{ product: "Eggs", quantity: 30 }, { product: "Bread", quantity: 6 }] },
    { date: "2026-12-12", items: [{ product: "Eggs", quantity: 8 }] },
    { date: "2026-12-15", items: [{ product: "Bread", quantity: 4 }] },
    { date: "2026-12-17", items: [{ product: "Eggs", quantity: 26 }] },
    // Bread: two Sales entries on the 18th are two points of forecast
    // history, not one day. The first sets this week's unit.
    { date: "2026-12-18", items: [{ product: "Bread", quantity: 5, unit: "pieces" }] },
    { date: "2026-12-18", items: [{ product: "Bread", quantity: 3 }] },
    // Plums: inactive, so no forecast, but still in the sales figures.
    { date: "2026-12-19", items: [{ product: "Plums", quantity: 2.25 }] },
    { date: "2026-12-21", items: [{ product: "Eggs", quantity: 12 }] },
    { date: "2026-12-23", items: [{ product: "Eggs", quantity: 9 }] },
    { date: "2026-12-23", items: [{ product: "Plums", quantity: 1.5 }] },
  ],

  /** With fewer Sales entries than this, there are no forecasts. */
  minEntriesForForecasts: 5,

  /**
   * What Claude is sent for Insights, and a reply that covers the mapping:
   * an unknown type and a non-string headline are dropped, `content` stands
   * in for `headline`, only the first 5 are kept, and only the first of each
   * type is stored (@@unique([businessId, date, type])).
   */
  llm: {
    maxTokens: 512,
    userMessage: "Here is the sales data for this business:\n{\"thisWeek\":{\"Eggs\":47,\"Bread\":8,\"Plums\":4},\"previousWeek\":{\"Eggs\":38,\"Bread\":10},\"thisWeekTotal\":59,\"previousWeekTotal\":48,\"weekdayTotals\":{\"Thursday\":26,\"Friday\":8,\"Saturday\":2,\"Monday\":12,\"Wednesday\":11}}",
    reply: [
      { type: "SUMMARY", headline: "Thursday carries your week", description: "Eggs led with 26 dozen." },
      { type: "TREND", headline: "Eggs up 24%" },
      { type: "FORECAST", headline: "Not a type" },
      { type: "TREND", headline: "Bread down 20%", description: "A second TREND, not stored." },
      { type: "COMPARISON", content: "Total up 22% vs last week" },
      { type: "TOP_PRODUCTS", headline: 42 },
      { type: "TOP_PRODUCTS", headline: "Top 3 are 100% of volume" },
      { type: "SUMMARY", headline: "Past the first 5, so dropped" },
    ],
    expected: [
      { type: "SUMMARY", content: "Thursday carries your week", generationMethod: "llm", metadata: { description: "Eggs led with 26 dozen." } },
      { type: "TREND", content: "Eggs up 24%", generationMethod: "llm", metadata: null },
      { type: "COMPARISON", content: "Total up 22% vs last week", generationMethod: "llm", metadata: null },
      { type: "TOP_PRODUCTS", content: "Top 3 are 100% of volume", generationMethod: "llm", metadata: null },
    ],
  },

  /**
   * The dashboard as the Vendor sees it, with Claude unavailable so the
   * Insights come from the templates. Product IDs are replaced by names.
   * Only one Insight of each type is stored, so the template's second
   * SUMMARY ("Thursday is your strongest day") never shows.
   */
  expected: {
    totalEntries: 15,
    today: {
      date: "2026-12-23",
      totalQuantity: 10.5,
      items: [
        {
          product: "Eggs",
          quantity: 9,
          unit: "dozen"
        },
        {
          product: "Plums",
          quantity: 1.5,
          unit: "kg"
        }
      ]
    },
    week: {
      totalQuantity: 58.8,
      previousWeekQuantity: 48,
      changePercent: 22.4,
      days: [
        {
          date: "2026-12-17",
          quantity: 26
        },
        {
          date: "2026-12-18",
          quantity: 8
        },
        {
          date: "2026-12-19",
          quantity: 2.25
        },
        {
          date: "2026-12-20",
          quantity: 0
        },
        {
          date: "2026-12-21",
          quantity: 12
        },
        {
          date: "2026-12-22",
          quantity: 0
        },
        {
          date: "2026-12-23",
          quantity: 10.5
        }
      ]
    },
    topProducts: [
      {
        product: "Eggs",
        quantity: 47,
        unit: "dozen",
        rank: 1
      },
      {
        product: "Bread",
        quantity: 8,
        unit: "pieces",
        rank: 2
      },
      {
        product: "Plums",
        quantity: 3.8,
        unit: "kg",
        rank: 3
      }
    ],
    nextDay: {
      date: "2026-12-24",
      dataPoints: 15,
      holiday: {
        name: "Christmas Eve",
        type: "pre-holiday"
      },
      forecasts: [
        {
          product: "Eggs",
          quantity: 27,
          unit: "dozen",
          confidence: 0.45,
          holidayAdjusted: true,
          breakdown: {
            weekdayAvg: 25.5,
            recentAvg: 18.7,
            holidayMultiplier: 1.2
          },
          pastWeek: [
            26,
            0,
            0,
            0,
            12,
            0,
            9
          ],
          recentAvg: 6.7,
          trend: 303
        },
        {
          product: "Milk",
          quantity: 12,
          unit: "liters",
          confidence: 0.3,
          holidayAdjusted: true,
          breakdown: {
            weekdayAvg: 0,
            recentAvg: 10,
            holidayMultiplier: 1.2
          },
          pastWeek: [],
          recentAvg: 0,
          trend: null
        },
        {
          product: "Bread",
          quantity: 6,
          unit: "loaves",
          confidence: 0.46,
          holidayAdjusted: true,
          breakdown: {
            weekdayAvg: 6,
            recentAvg: 4.5,
            holidayMultiplier: 1.2
          },
          pastWeek: [
            0,
            8,
            0,
            0,
            0,
            0,
            0
          ],
          recentAvg: 1.1,
          trend: 445
        }
      ]
    },
    weekAhead: [
      {
        product: "Eggs",
        unit: "dozen",
        days: [
          {
            date: "2026-12-24",
            quantity: 27
          },
          {
            date: "2026-12-25",
            quantity: 6
          },
          {
            date: "2026-12-26",
            quantity: 7
          },
          {
            date: "2026-12-27",
            quantity: 21
          },
          {
            date: "2026-12-28",
            quantity: 15
          },
          {
            date: "2026-12-29",
            quantity: 19
          },
          {
            date: "2026-12-30",
            quantity: 13
          }
        ]
      },
      {
        product: "Bread",
        unit: "loaves",
        days: [
          {
            date: "2026-12-24",
            quantity: 6
          },
          {
            date: "2026-12-25",
            quantity: 1
          },
          {
            date: "2026-12-26",
            quantity: 3
          },
          {
            date: "2026-12-27",
            quantity: 5
          },
          {
            date: "2026-12-28",
            quantity: 5
          },
          {
            date: "2026-12-29",
            quantity: 4
          },
          {
            date: "2026-12-30",
            quantity: 5
          }
        ]
      },
      {
        product: "Milk",
        unit: "liters",
        days: [
          {
            date: "2026-12-24",
            quantity: 12
          },
          {
            date: "2026-12-25",
            quantity: 3
          },
          {
            date: "2026-12-26",
            quantity: 6
          },
          {
            date: "2026-12-27",
            quantity: 11
          },
          {
            date: "2026-12-28",
            quantity: 10
          },
          {
            date: "2026-12-29",
            quantity: 10
          },
          {
            date: "2026-12-30",
            quantity: 10
          }
        ]
      }
    ],
    insights: [
      {
        type: "TREND",
        content: "Eggs sales up 24%",
        generationMethod: "template",
        metadata: {
          productId: "Eggs",
          change: 24,
          description: "Biggest mover this week."
        }
      },
      {
        type: "COMPARISON",
        content: "Total sales up 22% vs last week",
        generationMethod: "template",
        metadata: {
          thisTotal: 59,
          prevTotal: 48,
          description: "Momentum is building."
        }
      },
      {
        type: "TOP_PRODUCTS",
        content: "Top 3 drive 100% of volume",
        generationMethod: "template",
        metadata: {
          concentration: 100,
          topProducts: [
            "Eggs",
            "Bread",
            "Plums"
          ],
          description: "Focus your prep there."
        }
      },
      {
        type: "SUMMARY",
        content: "59 units this week",
        generationMethod: "template",
        metadata: {
          totalUnits: 59,
          productCount: 3,
          description: "Across 3 products."
        }
      }
    ]
  },
} as const;
