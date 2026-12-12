import type { BusinessDate } from "../calendar/business-date.js";

/** One Sales entry with its Sales items added up per Product. */
export interface EntryTotals {
  date: BusinessDate;
  /** Quantity per Product ID, for the Products the entry has items for. */
  byProduct: Map<string, number>;
}

/**
 * Adds up each Sales entry's items per Product, keeping the entries' order.
 * The Legacy forecast reads history one point per Sales entry, not per day
 * (ADR-023 §2), so this isn't Sales history (Architecture §6.8); #165
 * replaces it.
 */
export function totalEntries(
  entries: readonly { date: BusinessDate; items: readonly { productId: string; quantity: number }[] }[]
): EntryTotals[] {
  return entries.map(({ date, items }) => {
    const byProduct = new Map<string, number>();
    for (const { productId, quantity } of items) byProduct.set(productId, (byProduct.get(productId) ?? 0) + quantity);
    return { date, byProduct };
  });
}
