import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
// The API's e2e suite runs the same cases against GET /products (ADR-023 §2).
import { TREND_CASES } from "../../../../api/test/product-trends.cases";

type Row = {
  date: Date;
  items: {
    productId: string;
    quantity: number;
    unit: string | null;
    product: { id: string; name: string; defaultUnit: string | null };
  }[];
};

// Sales entries stored as the Legacy API stores them: a @db.Date at UTC midnight.
const rows: Row[] = TREND_CASES.sales.map(({ date, product, quantity }) => {
  const { defaultUnit } = TREND_CASES.products.find((p) => p.name === product)!;
  return {
    date: new Date(`${date}T00:00:00.000Z`),
    items: [{ productId: product, quantity, unit: null, product: { id: product, name: product, defaultUnit } }],
  };
});

// Answers the two date-range queries getProductDailyHistory makes.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    salesEntry: {
      findMany: async ({ where }: { where: { date: { gte: Date; lt?: Date } } }) =>
        rows.filter(({ date }) => date >= where.date.gte && (!where.date.lt || date < where.date.lt)),
    },
  },
}));

const { getProductDailyHistory } = await import("../analytics");

describe("getProductDailyHistory (characterisation)", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(TREND_CASES.now));
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it("gives each Product's average per day and trend over the last 7 days", async () => {
    const history = await getProductDailyHistory("business", TREND_CASES.timezone, 7);
    const byName = new Map(history.map((h) => [h.productId, { avgPerDay: h.avgPerDay, trend: h.trend }]));

    const actual = Object.fromEntries(TREND_CASES.products.map(({ name }) => [name, byName.get(name) ?? null]));
    expect(actual).toEqual(TREND_CASES.expected);
  });
});
