import * as z from "zod";

// GET /dashboard (#39, ADR-023): the App's Home screen in one read, built
// from Sales history, forecasts and Insights. Quantities are raw numbers,
// rounded only where the Legacy API rounded them; the App formats them.
// "Today" and every window are the Business's dates.

const businessDate = z.iso.date();
const unit = z.string().optional().describe("Omitted when the Product has no unit.");

export const holidayTypeSchema = z.enum(["closed", "low", "pre-holiday", "post-holiday"]);

export const nextDayProductForecastSchema = z.object({
  productId: z.string(),
  product: z.string(),
  unit,
  quantity: z.number().int().describe("The Forecast, holiday adjustment included."),
  confidence: z.number().describe("0 to 1, from how much history there is and how much it varies."),
  holidayAdjusted: z.boolean(),
  breakdown: z.object({
    weekdayAvg: z.number().describe("Average of the last 4 Sales entries on the same weekday, to 1 decimal."),
    recentAvg: z.number().describe("Average of the last 7 Sales entries, to 1 decimal."),
    holidayMultiplier: z.number(),
  }),
  pastWeek: z
    .array(z.number())
    .describe("Quantity sold on each of the last 7 days, oldest first, to 1 decimal; empty when nothing sold in the last 14 days."),
  recentAvg: z.number().describe("Average per day over the last 7 days, to 1 decimal; 0 when `pastWeek` is empty."),
  trend: z
    .number()
    .int()
    .optional()
    .describe("Percent the Forecast is above (or below) `recentAvg`; omitted when `recentAvg` is 0."),
});

export const weekAheadProductForecastSchema = z.object({
  productId: z.string(),
  product: z.string(),
  unit,
  days: z.array(z.object({ date: businessDate, quantity: z.number().int() })).describe("Tomorrow and the 6 days after."),
});

export const insightSchema = z.object({
  id: z.string(),
  type: z.enum(["TREND", "COMPARISON", "TOP_PRODUCTS", "SUMMARY"]),
  content: z.string().describe("The headline."),
  generationMethod: z.enum(["llm", "template"]),
  metadata: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("`description` is the line under the headline; template Insights add their figures."),
});

export const dashboardSchema = z.object({
  totalEntries: z.number().int().describe("Sales entries the Business has logged, all time."),
  today: z.object({
    date: businessDate,
    totalQuantity: z.number(),
    items: z.array(z.object({ productId: z.string(), product: z.string(), quantity: z.number(), unit })),
  }),
  week: z.object({
    totalQuantity: z.number().describe("The last 7 days, today included, to 1 decimal."),
    previousWeekQuantity: z.number().describe("The 7 days before those, to 1 decimal."),
    changePercent: z.number().describe("To 1 decimal; 0 when nothing sold the week before."),
    days: z.array(z.object({ date: businessDate, quantity: z.number() })),
  }),
  topProducts: z
    .array(
      z.object({
        productId: z.string(),
        product: z.string(),
        quantity: z.number().describe("Over the last 7 days, to 1 decimal."),
        unit,
        rank: z.number().int(),
      })
    )
    .describe("The 5 best sellers of the last 7 days, most first."),
  nextDayForecast: z
    .object({
      date: businessDate,
      dataPoints: z.number().int().describe("Sales entries the Forecasts draw on (all time)."),
      holiday: z.object({ name: z.string(), type: holidayTypeSchema }).optional(),
      forecasts: z.array(nextDayProductForecastSchema).describe("Active Products with a Forecast above 0, most first."),
    })
    .optional()
    .describe("Omitted until the Business has 5 Sales entries."),
  weekAheadForecast: z
    .array(weekAheadProductForecastSchema)
    .optional()
    .describe("Omitted until the Business has 5 Sales entries."),
  insights: z.array(insightSchema).describe("Today's Insights, generated on the first read of the day."),
  insightsGeneratedAt: z.iso.datetime(),
});

export type HolidayType = z.infer<typeof holidayTypeSchema>;
export type NextDayProductForecast = z.infer<typeof nextDayProductForecastSchema>;
export type WeekAheadProductForecast = z.infer<typeof weekAheadProductForecastSchema>;
export type Insight = z.infer<typeof insightSchema>;
export type Dashboard = z.infer<typeof dashboardSchema>;
