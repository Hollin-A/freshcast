import { BusinessDate } from "../calendar/business-date.js";
import type { SalesTotals } from "../sales-history/sales-totals.js";

/** What Insights are generated from: this week and the week before. */
export interface WeekFigures {
  /** Each Product sold this week, in the order first sold. */
  thisWeek: { productId: string; name: string; quantity: number }[];
  previousWeek: { productId: string; name: string; quantity: number }[];
  /** Each day this week with sales, oldest first; `weekday` is 0 for Sunday. */
  days: { weekday: number; quantity: number }[];
}

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Insight figures from Sales history for this week (`trailing(7)`) and the
 * week before. Quantities are positive, so a day with sales is a day with
 * a Sales entry, as the Legacy API counted them.
 */
export function weekFigures(thisWeek: SalesTotals, previousWeek: SalesTotals): WeekFigures {
  const products = (totals: SalesTotals) =>
    totals.byProduct.map(({ productId, name, quantity }) => ({ productId, name, quantity }));
  return {
    thisWeek: products(thisWeek),
    previousWeek: products(previousWeek),
    days: thisWeek.byDay
      .filter(({ quantity }) => quantity > 0)
      .map(({ date, quantity }) => ({ weekday: BusinessDate.weekday(date), quantity })),
  };
}

export const sum = (products: readonly { quantity: number }[]) => products.reduce((s, p) => s + p.quantity, 0);
