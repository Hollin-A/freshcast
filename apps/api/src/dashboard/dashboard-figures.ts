import type { Dashboard } from "@freshcast/shared";
import type { BusinessDate } from "../calendar/business-date.js";
import type { ProductForecast } from "../forecasts/forecast-model.js";
import type { ProductTrend } from "../products/product-trends.js";
import type { ProductDailyTotals, SalesTotals } from "../sales-history/sales-totals.js";

// The dashboard's sales figures, moved from the Legacy API's
// services/analytics.ts and the GET /api/dashboard route (#39). Results and
// rounding are unchanged (ADR-023 §2); test/dashboard.cases.ts pins them.

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Omits an unset unit, as ADR-023 asks of optional fields. */
const withUnit = (unit: string | null) => (unit !== null ? { unit } : {});

/** Today's Sales items per Product, quantities not rounded. */
export function todaySummary(date: BusinessDate, today: SalesTotals): Dashboard["today"] {
  return {
    date,
    totalQuantity: today.byProduct.reduce((sum, p) => sum + p.quantity, 0),
    items: today.byProduct.map(({ productId, name, quantity, unit }) => ({
      productId,
      product: name,
      quantity,
      ...withUnit(unit),
    })),
  };
}

/** This week against the week before, and this week's days (not rounded). */
export function weekSummary(thisWeek: SalesTotals, previousWeek: SalesTotals): Dashboard["week"] {
  const total = (totals: SalesTotals) => totals.byDay.reduce((sum, d) => sum + d.quantity, 0);
  const current = total(thisWeek);
  const previous = total(previousWeek);
  const changePercent = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  return {
    totalQuantity: round1(current),
    previousWeekQuantity: round1(previous),
    changePercent: round1(changePercent),
    days: thisWeek.byDay.map(({ date, quantity }) => ({ date, quantity })),
  };
}

/** The `limit` Products that sold most this week; equal quantities keep the order first sold. */
export function topProducts(thisWeek: SalesTotals, limit = 5): Dashboard["topProducts"] {
  return [...thisWeek.byProduct]
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, limit)
    .map(({ productId, name, quantity, unit }, i) => ({
      productId,
      product: name,
      quantity: round1(quantity),
      ...withUnit(unit),
      rank: i + 1,
    }));
}

/**
 * A Next-day forecast with the Product's last 7 days beside it. `trends` is
 * `productTrends()` for the same weeks: a Product missing from it sold
 * nothing in the last 14 days and gets an empty `pastWeek`.
 */
export function withPastWeek(
  forecast: ProductForecast,
  trends: ReadonlyMap<string, ProductTrend>,
  thisWeek: readonly ProductDailyTotals[],
  days: number
): NonNullable<Dashboard["nextDayForecast"]>["forecasts"][number] {
  const { unit, ...rest } = forecast;
  const trend = trends.get(forecast.productId);
  const daily = thisWeek.find((p) => p.productId === forecast.productId)?.daily ?? Array<number>(days).fill(0);
  const recentAvg = trend?.avgPerDay ?? 0;
  return {
    ...rest,
    ...withUnit(unit),
    pastWeek: trend ? daily.map(round1) : [],
    recentAvg,
    ...(recentAvg > 0 && { trend: Math.round(((forecast.quantity - recentAvg) / recentAvg) * 100) }),
  };
}
