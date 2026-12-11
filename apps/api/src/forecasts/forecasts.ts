import { Injectable } from "@nestjs/common";
import type { CalendarSnapshot } from "../calendar/business-calendar.js";
import { BusinessDate } from "../calendar/business-date.js";
import { InjectScopedPrisma, type ScopedPrismaClient } from "../database/scoped-prisma.js";
import { type EntryTotals, totalEntries } from "./forecast-history.js";
import {
  HISTORY_DAYS,
  MIN_ENTRIES_FOR_FORECASTS,
  type NextDayForecast,
  nextDayForecast,
  type WeekAheadForecast,
  weekAheadForecast,
} from "./forecast-model.js";

export interface Forecasts {
  nextDay: NextDayForecast;
  weekAhead: WeekAheadForecast[];
}

/**
 * The Business's Forecast readiness and its Next-day and Week-ahead
 * forecasts for its active Products. Reads its own history, one point per
 * Sales entry (`forecast-history.ts`), not Sales history.
 */
@Injectable()
export class Forecaster {
  constructor(@InjectScopedPrisma() private readonly db: ScopedPrismaClient) {}

  /** Forecast readiness: the Sales entries the Business has logged, all time. */
  entryCount(): Promise<number> {
    return this.db.salesEntry.count();
  }

  /** `undefined` while `entryCount` is under `MIN_ENTRIES_FOR_FORECASTS`. */
  async forecast(calendar: CalendarSnapshot, region: string, entryCount: number): Promise<Forecasts | undefined> {
    if (entryCount < MIN_ENTRIES_FOR_FORECASTS) return undefined;

    const [products, history] = await Promise.all([
      // The Legacy query had no order, and Postgres returns rows in the order they were added.
      this.db.product.findMany({
        where: { isActive: true },
        select: { id: true, name: true, defaultUnit: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      this.history(calendar),
    ]);

    return {
      nextDay: nextDayForecast(products, history, calendar.tomorrow, region),
      weekAhead: weekAheadForecast(products, history, calendar.weekAhead(), region),
    };
  }

  /** The last `HISTORY_DAYS` days of Sales entries, newest first. */
  private async history(calendar: CalendarSnapshot): Promise<EntryTotals[]> {
    const { from, to } = calendar.trailing(HISTORY_DAYS);
    const entries = await this.db.salesEntry.findMany({
      where: { date: { gte: BusinessDate.toDbDate(from), lte: BusinessDate.toDbDate(to) } },
      // Postgres gave the Legacy API same-date entries in no set order; the later one comes first here.
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: { date: true, items: { select: { productId: true, quantity: true } } },
    });
    return totalEntries(entries.map((entry) => ({ ...entry, date: BusinessDate.fromDbDate(entry.date) })));
  }
}
