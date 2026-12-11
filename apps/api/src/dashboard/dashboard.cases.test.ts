import { describe, expect, it } from "vitest";
import { DASHBOARD_CASES } from "../../test/dashboard.cases.js";
import { BusinessDate } from "../calendar/business-date.js";
import { CalendarSnapshot } from "../calendar/business-calendar.js";
import { HISTORY_DAYS, nextDayForecast, weekAheadForecast } from "../forecasts/forecast-model.js";
import { templateInsights } from "../insights/insight-templates.js";
import { insightReplySchema, insightUserMessage, toInsights } from "../insights/llm-insights.js";
import { weekFigures } from "../insights/week-figures.js";
import { productTrends, TREND_DAYS } from "../products/product-trends.js";
import type { DateWindow } from "../calendar/business-date.js";
import { totalEntries } from "../forecasts/forecast-history.js";
import { totalSales } from "../sales-history/sales-totals.js";
import { todaySummary, topProducts, weekSummary, withPastWeek } from "./dashboard-figures.js";

// The dashboard's characterisation cases through the pure functions, with
// Product names as IDs. test/dashboard.e2e-spec.ts runs them through the
// route against the database.

const C = DASHBOARD_CASES;
const calendar = new CalendarSnapshot(BusinessDate.parse(C.now.slice(0, 10)));
const products = C.products.map((p) => ({ id: p.name, ...p }));
const entries = C.entries.map((entry) => ({ ...entry, date: BusinessDate.parse(entry.date) }));
const inWindow = ({ from, to }: DateWindow) => entries.filter((e) => e.date >= from && e.date <= to);

function salesTotals(window: DateWindow) {
  return totalSales(
    window,
    inWindow(window).map(({ date, items }) => ({
      date,
      items: items.map((item) => {
        const product = products.find((p) => p.name === item.product)!;
        return {
          productId: product.id,
          quantity: item.quantity,
          unit: "unit" in item ? item.unit : null,
          product: { name: product.name, defaultUnit: product.defaultUnit },
        };
      }),
    }))
  );
}

/** In the cases' shape: no Product ID, and a missing unit as null. */
function caseShape<T extends { productId: string; unit?: string | null }>(value: T) {
  const { productId, unit, ...rest } = value;
  void productId;
  return { ...rest, unit: unit ?? null };
}

describe("dashboard figures (characterisation)", () => {
  const today = salesTotals({ from: calendar.today, to: calendar.today });
  const thisWeek = salesTotals(calendar.trailing(TREND_DAYS));
  const previousWeek = salesTotals(calendar.trailing(TREND_DAYS, { weeksBack: 1 }));

  it("gives today's and this week's sales and the top Products", () => {
    const { date, totalQuantity, items } = todaySummary(calendar.today, today);
    expect({ date, totalQuantity, items: items.map(caseShape) }).toEqual(C.expected.today);
    expect(weekSummary(thisWeek, previousWeek)).toEqual(C.expected.week);
    expect(topProducts(thisWeek).map(caseShape)).toEqual(C.expected.topProducts);
  });

  it("gives the Next-day and Week-ahead forecasts", () => {
    const active = products.filter((p) => p.isActive);
    // Newest first, the later of two entries on one date first, as SalesHistory.entries() reads them.
    const history = totalEntries(
      inWindow(calendar.trailing(HISTORY_DAYS))
        .map((entry, index) => ({ ...entry, index }))
        .sort((a, b) => BusinessDate.compare(b.date, a.date) || b.index - a.index)
        .map(({ date, items }) => ({ date, items: items.map((i) => ({ productId: i.product, quantity: i.quantity })) }))
    );
    const trends = productTrends(thisWeek, previousWeek);

    const nextDay = nextDayForecast(active, history, calendar.tomorrow, C.region);
    expect({
      date: nextDay.date,
      holiday: nextDay.holiday && { name: nextDay.holiday.name, type: nextDay.holiday.type },
      forecasts: nextDay.forecasts.map((f) => {
        const { trend, ...rest } = withPastWeek(f, trends, thisWeek.byProductByDay, TREND_DAYS);
        return { ...caseShape(rest), trend: trend ?? null };
      }),
    }).toEqual({
      date: C.expected.nextDay.date,
      holiday: C.expected.nextDay.holiday,
      forecasts: C.expected.nextDay.forecasts,
    });

    expect(
      weekAheadForecast(active, history, calendar.weekAhead(), C.region).map(caseShape)
    ).toEqual(C.expected.weekAhead);
  });

  it("gives the template Insights, of which only the first of each type is stored", () => {
    const stored = templateInsights(weekFigures(thisWeek, previousWeek)).filter(
      (insight, i, all) => all.findIndex((other) => other.type === insight.type) === i
    );
    expect(stored).toEqual(C.expected.insights);
  });

  it("sends Claude the week's figures and maps its reply", () => {
    expect(insightUserMessage(weekFigures(thisWeek, previousWeek))).toBe(C.llm.userMessage);

    const mapped = toInsights(insightReplySchema.parse(C.llm.reply))
      .map((insight) => ({ metadata: null, ...insight }))
      .filter((insight, i, all) => all.findIndex((other) => other.type === insight.type) === i);
    expect(mapped).toEqual(C.llm.expected);
  });
});
