import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Prisma } from "@freshcast/db";
// The API's e2e suite runs the same cases against GET /dashboard (ADR-023 §2).
import { DASHBOARD_CASES } from "../../../../../../api/test/dashboard.cases";

/** The Legacy response's fields the cases cover (the App reads the API's since the #39 switch). */
type LegacyDashboard = {
  totalEntries: number;
  todaySummary: { date: string; totalQuantity: number; items: unknown[] };
  weekSummary: {
    totalQuantity: number;
    previousWeekQuantity: number;
    changePercent: number;
    dailyBreakdown: { date: string; totalQuantity: number }[];
  };
  topProducts: { product: string; totalQuantity: number; unit: string | null; rank: number }[];
  forecast: {
    forecastDate: string;
    dataPoints: number;
    holiday: { name: string; type: string } | null;
    predictions: {
      product: string;
      predictedQuantity: number;
      unit: string | null;
      confidence: number;
      holidayAdjusted: boolean;
      breakdown: { weekdayAvg: number; recentAvg: number; holidayMultiplier: number };
      pastWeek: number[];
      recentAvg: number;
      trend: string;
    }[];
  } | null;
  weeklyForecast: {
    product: string;
    unit: string | null;
    daily: { date: string; predictedQuantity: number }[];
  }[] | null;
  insights: { type: string; content: string; generationMethod: string; metadata: unknown }[];
};

type Item = {
  productId: string;
  quantity: number;
  unit: string | null;
  product: { id: string; name: string; defaultUnit: string | null };
};
type Row = { date: Date; index: number; items: Item[] };
type DateFilter = { gte?: Date; lt?: Date; lte?: Date };

const products = DASHBOARD_CASES.products.map((p) => ({ id: p.name, ...p }));

// Sales entries stored as the Legacy API stores them: a @db.Date at UTC midnight.
const allRows: Row[] = DASHBOARD_CASES.entries.map((entry, index) => ({
  date: new Date(`${entry.date}T00:00:00.000Z`),
  index,
  items: entry.items.map((item) => {
    const product = products.find((p) => p.name === item.product)!;
    return {
      productId: product.id,
      quantity: item.quantity,
      unit: "unit" in item ? item.unit : null,
      product: { id: product.id, name: product.name, defaultUnit: product.defaultUnit },
    };
  }),
}));
let rows = allRows;

const inWindow = (date: Date, { gte, lt, lte }: DateFilter = {}) =>
  (!gte || date >= gte) && (!lt || date < lt) && (!lte || date <= lte);

type Insight = { id: string; date: Date; type: string; content: string; generationMethod: string; metadata: unknown; createdAt: Date };
let insights: Insight[] = [];

// Answers the dashboard's queries from the rows above. Postgres returns
// rows without an ORDER BY in no set order; this mock uses creation order.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    salesEntry: {
      count: async () => rows.length,
      findMany: async ({
        where,
        include,
        orderBy,
      }: {
        where: { date: DateFilter };
        include: { items: true | { where?: { productId: string } } };
        orderBy?: { date: "desc" };
      }) => {
        const productId = include.items !== true ? include.items.where?.productId : undefined;
        const found = rows
          .filter(({ date }) => inWindow(date, where.date))
          .map(({ date, index, items }) => ({
            date,
            index,
            items: productId ? items.filter((i) => i.productId === productId) : items,
          }));
        // Newest first, the later of two Sales entries on one date first (as the API orders them).
        if (orderBy) found.sort((a, b) => b.date.getTime() - a.date.getTime() || b.index - a.index);
        return found;
      },
    },
    product: {
      findMany: async ({ where }: { where: { isActive: boolean } }) =>
        products.filter((p) => p.isActive === where.isActive),
    },
    dailyInsight: {
      findFirst: async ({ where }: { where: { date: DateFilter } }) =>
        insights.filter((i) => inWindow(i.date, where.date)).at(-1) ?? null,
      findMany: async ({ where }: { where: { date: DateFilter } }) =>
        insights.filter((i) => inWindow(i.date, where.date)),
      // @@unique([businessId, date, type]) with skipDuplicates: the first of each type is kept.
      createMany: async ({ data }: { data: Omit<Insight, "id" | "createdAt">[] }) => {
        for (const row of data) {
          if (insights.some((i) => i.date.getTime() === row.date.getTime() && i.type === row.type)) continue;
          const metadata = row.metadata === Prisma.JsonNull ? null : row.metadata;
          insights.push({ ...row, metadata, id: `insight-${insights.length + 1}`, createdAt: new Date() });
        }
      },
    },
  },
}));

// The real helpers load next-auth, which plain Node can't import.
vi.mock("@/lib/api-helpers", () => ({
  getBusinessContext: async () => ({
    businessId: "business",
    timezone: DASHBOARD_CASES.timezone,
    region: DASHBOARD_CASES.region,
  }),
  ok: (data: unknown) => Response.json({ data }),
  errorResponse: (code: string, message: string, status: number) =>
    Response.json({ error: { code, message } }, { status }),
}));

const generateJSON = vi.fn();
vi.mock("@/lib/claude", () => ({ generateJSON: (...args: unknown[]) => generateJSON(...args) }));

const { GET } = await import("../route");

/** The Legacy response in the shape of DASHBOARD_CASES.expected. */
function toCaseShape(data: LegacyDashboard) {
  return {
    totalEntries: data.totalEntries,
    today: {
      date: data.todaySummary.date,
      totalQuantity: data.todaySummary.totalQuantity,
      items: data.todaySummary.items,
    },
    week: {
      totalQuantity: data.weekSummary.totalQuantity,
      previousWeekQuantity: data.weekSummary.previousWeekQuantity,
      changePercent: data.weekSummary.changePercent,
      days: data.weekSummary.dailyBreakdown.map((d) => ({ date: d.date, quantity: d.totalQuantity })),
    },
    topProducts: data.topProducts.map((p) => ({ product: p.product, quantity: p.totalQuantity, unit: p.unit, rank: p.rank })),
    nextDay: data.forecast && {
      date: data.forecast.forecastDate,
      dataPoints: data.forecast.dataPoints,
      holiday: data.forecast.holiday,
      forecasts: data.forecast.predictions.map((p) => ({
        product: p.product,
        quantity: p.predictedQuantity,
        unit: p.unit,
        confidence: p.confidence,
        holidayAdjusted: p.holidayAdjusted,
        breakdown: p.breakdown,
        pastWeek: p.pastWeek,
        recentAvg: p.recentAvg,
        // "+303%" in the Legacy API; a number in the API.
        trend: p.trend ? Number(p.trend.replace("%", "")) : null,
      })),
    },
    weekAhead:
      data.weeklyForecast?.map((w) => ({
        product: w.product,
        unit: w.unit,
        days: w.daily.map((d) => ({ date: d.date, quantity: d.predictedQuantity })),
      })) ?? null,
    insights: data.insights.map((i) => ({
      type: i.type,
      content: i.content,
      generationMethod: i.generationMethod,
      metadata: i.metadata,
    })),
  };
}

async function dashboard() {
  const res = await GET(new NextRequest("http://localhost/api/dashboard"), undefined);
  expect(res.status).toBe(200);
  return toCaseShape((await res.json()).data);
}

describe("GET /api/dashboard (characterisation)", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(DASHBOARD_CASES.now));
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    rows = allRows;
    insights = [];
    generateJSON.mockReset().mockResolvedValue(null);
  });

  it("gives the sales figures, forecasts and template Insights", async () => {
    expect(await dashboard()).toEqual(DASHBOARD_CASES.expected);
  });

  it("sends Claude the week's figures and maps its Insights", async () => {
    generateJSON.mockResolvedValue(DASHBOARD_CASES.llm.reply);

    const { insights } = await dashboard();

    expect(generateJSON.mock.calls).toEqual([
      [expect.any(String), DASHBOARD_CASES.llm.userMessage, DASHBOARD_CASES.llm.maxTokens],
    ]);
    expect(insights).toEqual(DASHBOARD_CASES.llm.expected);
  });

  it("reads today's stored Insights instead of generating them again", async () => {
    generateJSON.mockResolvedValue(DASHBOARD_CASES.llm.reply);

    await dashboard();
    const { insights } = await dashboard();

    expect(generateJSON).toHaveBeenCalledTimes(1);
    expect(insights).toEqual(DASHBOARD_CASES.llm.expected);
  });

  it("has no forecasts below the minimum number of Sales entries", async () => {
    rows = allRows.slice(0, DASHBOARD_CASES.minEntriesForForecasts - 1);

    const { nextDay, weekAhead } = await dashboard();

    expect(nextDay).toBeNull();
    expect(weekAhead).toBeNull();
  });
});
