import { describe, expect, it } from "vitest";
import { TREND_CASES } from "../../test/product-trends.cases.js";
import { BusinessCalendar } from "../calendar/business-calendar.js";
import { BusinessDate, type DateWindow } from "../calendar/business-date.js";
import { FixedClock } from "../calendar/clock.js";
import { totalSales } from "../sales-history/sales-totals.js";
import { productTrends, TREND_DAYS } from "./product-trends.js";

const calendar = new BusinessCalendar(new FixedClock(new Date(TREND_CASES.now))).forBusiness(TREND_CASES);

/** What SalesHistory.read(window) returns for the cases' sales, without a database. */
function totalsFor(window: DateWindow) {
  const inWindow = TREND_CASES.sales.filter(
    ({ date }) => BusinessDate.compare(BusinessDate.parse(date), window.from) >= 0
      && BusinessDate.compare(BusinessDate.parse(date), window.to) <= 0
  );
  return totalSales(
    window,
    inWindow.map(({ date, product, quantity }) => ({
      date: BusinessDate.parse(date),
      items: [{ productId: product, quantity, unit: null, product: { name: product, defaultUnit: null } }],
    }))
  );
}

describe("productTrends", () => {
  it("gives the Legacy API's figures for every characterisation case", () => {
    const trends = productTrends(
      totalsFor(calendar.trailing(TREND_DAYS)),
      totalsFor(calendar.trailing(TREND_DAYS, { weeksBack: 1 }))
    );

    const actual = Object.fromEntries(TREND_CASES.products.map(({ name }) => [name, trends.get(name) ?? null]));
    expect(actual).toEqual(TREND_CASES.expected);
  });

  it("returns nothing when nothing sold", () => {
    const empty = totalsFor({ from: BusinessDate.parse("2020-01-01"), to: BusinessDate.parse("2020-01-07") });
    expect(productTrends(empty, empty).size).toBe(0);
  });
});
