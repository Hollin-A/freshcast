import { BusinessDate } from "../calendar/business-date.js";
import type { EntryTotals } from "./forecast-history.js";
import { getHolidayMultiplier, type Holiday } from "./holidays.js";

// The forecast model, moved from the Legacy API's services/prediction-engine.ts
// (#39). Results are unchanged (ADR-023 §2): 60% the average of the last 4
// Sales entries on the target weekday, 40% the average of the last 7, times
// the holiday multiplier. History is one point per Sales entry, not per day;
// #165 decides what replaces it.

/** Forecasts need this many Sales entries, all time. */
export const MIN_ENTRIES_FOR_FORECASTS = 5;

/** How far back the history goes, in days, today included. */
export const HISTORY_DAYS = 60;

export interface ForecastProduct {
  id: string;
  name: string;
  defaultUnit: string | null;
}

export interface ProductForecast {
  productId: string;
  product: string;
  unit: string | null;
  quantity: number;
  confidence: number;
  holidayAdjusted: boolean;
  breakdown: { weekdayAvg: number; recentAvg: number; holidayMultiplier: number };
}

export interface NextDayForecast {
  date: BusinessDate;
  forecasts: ProductForecast[];
  holiday: Holiday | null;
}

export interface WeekAheadForecast {
  productId: string;
  product: string;
  unit: string | null;
  days: { date: BusinessDate; quantity: number }[];
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// Confidence thresholds based on data volume
// More data points = higher base confidence in predictions
const CONFIDENCE_LOW_MAX = 5; // < 5 entries: low confidence (0.3)
const CONFIDENCE_MODERATE_MAX = 15; // 5-14 entries: moderate (0.5)
const CONFIDENCE_GOOD_MAX = 30; // 15-29 entries: good (0.7)
// 30+ entries: high confidence (0.85)

export function calculateConfidence(sameWeekdayData: number[], recentData: number[]): number {
  const totalPoints = sameWeekdayData.length + recentData.length;
  let base: number;
  if (totalPoints < CONFIDENCE_LOW_MAX) base = 0.3;
  else if (totalPoints < CONFIDENCE_MODERATE_MAX) base = 0.5;
  else if (totalPoints < CONFIDENCE_GOOD_MAX) base = 0.7;
  else base = 0.85;

  const allData = [...sameWeekdayData, ...recentData];
  if (allData.length >= 2) {
    const avg = mean(allData);
    if (avg > 0) {
      const variance = allData.reduce((sum, v) => sum + (v - avg) ** 2, 0) / allData.length;
      const cv = Math.sqrt(variance) / avg;
      base *= Math.max(0.5, 1 - cv * 0.3);
    }
  }
  return Math.round(base * 100) / 100;
}

/**
 * Calculate a predicted quantity from weekday and recent data.
 * Uses 60% weekday weight + 40% recent weight.
 */
export function calculatePrediction(sameWeekdayData: number[], recentData: number[]): number {
  if (sameWeekdayData.length === 0 && recentData.length === 0) return 0;
  if (sameWeekdayData.length === 0) return mean(recentData);
  if (recentData.length === 0) return mean(sameWeekdayData);
  return 0.6 * mean(sameWeekdayData) + 0.4 * mean(recentData);
}

/** One Product's history, newest first: the date and quantity of each Sales entry it's in. */
type ProductHistory = { date: BusinessDate; quantity: number }[];

function productHistory(history: readonly EntryTotals[], productId: string): ProductHistory {
  return history.flatMap(({ date, byProduct }) => {
    const quantity = byProduct.get(productId);
    return quantity === undefined ? [] : [{ date, quantity }];
  });
}

function inputs(history: ProductHistory, date: BusinessDate) {
  const weekday = BusinessDate.weekday(date);
  return {
    sameWeekday: history
      .filter((h) => BusinessDate.weekday(h.date) === weekday)
      .slice(0, 4)
      .map((h) => h.quantity),
    recent: history.slice(0, 7).map((h) => h.quantity),
  };
}

/**
 * Tomorrow's Forecast for each Product with history, largest first. A
 * Product whose Forecast before the holiday adjustment is 0 is left out.
 * `history` is newest first (`SalesHistory.entries()`).
 */
export function nextDayForecast(
  products: readonly ForecastProduct[],
  history: readonly EntryTotals[],
  tomorrow: BusinessDate,
  region: string
): NextDayForecast {
  const { multiplier, holiday } = getHolidayMultiplier(tomorrow, region);
  const forecasts: ProductForecast[] = [];

  for (const product of products) {
    const productEntries = productHistory(history, product.id);
    if (productEntries.length === 0) continue;

    const { sameWeekday, recent } = inputs(productEntries, tomorrow);
    const predicted = calculatePrediction(sameWeekday, recent);
    if (predicted <= 0) continue;

    forecasts.push({
      productId: product.id,
      product: product.name,
      unit: product.defaultUnit,
      quantity: Math.round(predicted * multiplier),
      confidence: calculateConfidence(sameWeekday, recent),
      holidayAdjusted: multiplier !== 1.0,
      breakdown: {
        weekdayAvg: Math.round(mean(sameWeekday) * 10) / 10,
        recentAvg: Math.round(mean(recent) * 10) / 10,
        holidayMultiplier: multiplier,
      },
    });
  }

  // A stable sort: equal Forecasts keep the Products' order.
  return { date: tomorrow, forecasts: forecasts.sort((a, b) => b.quantity - a.quantity), holiday };
}

/**
 * Each Product's Forecast for each of `dates`, for Products with history and
 * a Forecast above 0 on at least one day.
 */
export function weekAheadForecast(
  products: readonly ForecastProduct[],
  history: readonly EntryTotals[],
  dates: readonly BusinessDate[],
  region: string
): WeekAheadForecast[] {
  const result: WeekAheadForecast[] = [];

  for (const product of products) {
    const productEntries = productHistory(history, product.id);
    if (productEntries.length === 0) continue;

    const days = dates.map((date) => {
      const { sameWeekday, recent } = inputs(productEntries, date);
      const { multiplier } = getHolidayMultiplier(date, region);
      return { date, quantity: Math.round(Math.max(calculatePrediction(sameWeekday, recent) * multiplier, 0)) };
    });

    if (days.some((d) => d.quantity > 0)) {
      result.push({ productId: product.id, product: product.name, unit: product.defaultUnit, days });
    }
  }
  return result;
}
