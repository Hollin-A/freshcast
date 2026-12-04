import type { SalesTotals } from "../sales-history/sales-totals.js";

/** The window the Product list's figures cover, in Business dates. */
export const TREND_DAYS = 7;

/** A Product's sales over the last `TREND_DAYS` days, as the Product list shows them. */
export interface ProductTrend {
  avgPerDay: number;
  /** Percent change from the window before, to 1 decimal; 0 when nothing sold then. */
  trend: number;
}

/**
 * Each Product's average per day this window and its change from the
 * previous window, keyed by Product ID. Products that sold nothing in
 * either window are left out.
 *
 * Kept from the Legacy API's `getProductDailyHistory` (ADR-023 §2), rounding
 * included: each day is rounded to 1 decimal before this window is added up,
 * the previous window isn't rounded, and a Product whose days all round to 0
 * counts as not sold this window. `test/product-trends.cases.ts` pins it.
 */
export function productTrends(
  current: SalesTotals,
  previous: SalesTotals,
  days = TREND_DAYS
): Map<string, ProductTrend> {
  const previousTotals = new Map(previous.byProduct.map((p) => [p.productId, p.quantity]));
  const productIds = new Set([...current.byProductByDay.map((p) => p.productId), ...previousTotals.keys()]);
  const currentDaily = new Map(current.byProductByDay.map((p) => [p.productId, p.daily]));

  const trends = new Map<string, ProductTrend>();
  for (const productId of productIds) {
    const daily = (currentDaily.get(productId) ?? []).map(round1);
    const currentTotal = daily.reduce((sum, quantity) => sum + quantity, 0);
    const previousTotal = previousTotals.get(productId) ?? 0;
    if (currentTotal <= 0 && previousTotal <= 0) continue;

    trends.set(productId, {
      avgPerDay: round1(currentTotal / days),
      trend: previousTotal > 0 ? Math.round(((currentTotal - previousTotal) / previousTotal) * 1000) / 10 : 0,
    });
  }
  return trends;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
