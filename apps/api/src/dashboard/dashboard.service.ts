import { Injectable, Logger } from "@nestjs/common";
import type { Dashboard } from "@freshcast/shared";
import type { SessionBusiness } from "../auth/auth-context.js";
import { BusinessCalendar, type CalendarSnapshot } from "../calendar/business-calendar.js";
import { Clock } from "../calendar/clock.js";
import { Forecaster, type Forecasts } from "../forecasts/forecasts.js";
import { Insights, type TodaysInsights } from "../insights/insights.js";
import { productTrends, TREND_DAYS } from "../products/product-trends.js";
import { SalesHistory } from "../sales-history/sales-history.js";
import { todaySummary, topProducts, weekSummary, withPastWeek } from "./dashboard-figures.js";

/**
 * The Home screen in one read (ADR-023 §6), built from Sales history,
 * `Forecaster` and `Insights` rather than queries of its own.
 */
@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    private readonly calendar: BusinessCalendar,
    private readonly clock: Clock,
    private readonly salesHistory: SalesHistory,
    private readonly forecaster: Forecaster,
    private readonly insights: Insights
  ) {}

  async read(business: SessionBusiness): Promise<Dashboard> {
    const calendar = this.calendar.forBusiness(business);
    const forecastsAfterCount = this.forecaster
      .entryCount()
      .then(async (count) => ({ count, forecasts: await this.forecasts(business, calendar, count) }));
    const [{ count: totalEntries, forecasts }, today, thisWeek, previousWeek, insights] = await Promise.all([
      forecastsAfterCount,
      this.salesHistory.read({ from: calendar.today, to: calendar.today }),
      this.salesHistory.read(calendar.trailing(TREND_DAYS)),
      this.salesHistory.read(calendar.trailing(TREND_DAYS, { weeksBack: 1 })),
      this.todaysInsights(business, calendar),
    ]);

    const trends = productTrends(thisWeek, previousWeek);
    return {
      totalEntries,
      today: todaySummary(calendar.today, today),
      week: weekSummary(thisWeek, previousWeek),
      topProducts: topProducts(thisWeek),
      ...(forecasts && {
        nextDayForecast: {
          date: forecasts.nextDay.date,
          dataPoints: totalEntries,
          ...(forecasts.nextDay.holiday && {
            holiday: { name: forecasts.nextDay.holiday.name, type: forecasts.nextDay.holiday.type },
          }),
          forecasts: forecasts.nextDay.forecasts.map((f) =>
            withPastWeek(f, trends, thisWeek.byProductByDay, TREND_DAYS)
          ),
        },
        weekAheadForecast: forecasts.weekAhead.map(({ unit, ...product }) => ({
          ...product,
          ...(unit !== null && { unit }),
        })),
      }),
      insights: insights.insights,
      insightsGeneratedAt: insights.generatedAt.toISOString(),
    };
  }

  // The Legacy dashboard still loaded when forecasts or Insights failed,
  // without them (ADR-023 §2); each failure is logged.

  private forecasts(
    business: SessionBusiness,
    calendar: CalendarSnapshot,
    entryCount: number
  ): Promise<Forecasts | undefined> {
    return this.forecaster.forecast(calendar, business.region, entryCount).catch((err: unknown) => {
      this.logger.error({ err }, "Forecasts failed; dashboard sent without them");
      return undefined;
    });
  }

  private todaysInsights(business: SessionBusiness, calendar: CalendarSnapshot): Promise<TodaysInsights> {
    return this.insights.today(business, calendar).catch((err: unknown) => {
      this.logger.error({ err }, "Insights failed; dashboard sent without them");
      return { insights: [], generatedAt: this.clock.now() };
    });
  }
}
