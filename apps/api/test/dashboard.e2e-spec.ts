import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Dashboard } from "@freshcast/shared";
import { FixedClock } from "../src/calendar/clock.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import { FakeLlmAdapter } from "../src/llm/fake-llm.adapter.js";
import { INSIGHT_SYSTEM_PROMPT } from "../src/insights/llm-insights.js";
import { DASHBOARD_CASES as C } from "./dashboard.cases.js";
import { type Fixtures, seedFixtures } from "./fixtures.js";
import { createE2eApp, resetDatabase } from "./harness.js";

// GET /dashboard (#39): the Legacy API's figures, forecasts and Insights
// (characterisation cases shared with apps/web), Insights generated once a
// Business date and stored, forecast readiness, and isolation from another
// Business.

describe("Dashboard (e2e)", () => {
  const clock = new FixedClock(new Date(C.now));
  const llm = new FakeLlmAdapter();
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;
  /** Product ID to name, for comparing with the cases. */
  let names: Map<string, string>;

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp({ clock, llm }));
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
    clock.set(new Date(C.now));
    llm.calls.length = 0;
  });

  afterAll(async () => {
    await app?.close();
  });

  const dashboard = async (cookie = fx.alpha.cookie): Promise<Dashboard> =>
    (await request(app.getHttpServer()).get("/dashboard").set("Cookie", cookie).expect(200)).body;

  /** The case's Products and Sales entries for `businessId`, entries one second apart. */
  async function seedCases(businessId: string, entries: readonly (typeof C.entries)[number][] = C.entries) {
    // The fixture's Tomatoes would be one more active Product with no sales.
    await prisma.product.deleteMany({ where: { businessId } });
    const ids = new Map<string, string>();
    for (const [i, product] of C.products.entries()) {
      const { id } = await prisma.product.create({
        data: { businessId, ...product, createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)) },
        select: { id: true },
      });
      ids.set(product.name, id);
    }
    for (const [i, entry] of entries.entries()) {
      await prisma.salesEntry.create({
        data: {
          businessId,
          date: new Date(`${entry.date}T00:00:00.000Z`),
          createdAt: new Date(Date.UTC(2026, 0, 2, 0, 0, i)),
          items: {
            create: entry.items.map((item) => ({
              productId: ids.get(item.product)!,
              quantity: item.quantity,
              unit: "unit" in item ? item.unit : null,
            })),
          },
        },
      });
    }
    names = new Map([...ids].map(([name, id]) => [id, name]));
  }

  /** The response in the cases' shape: Product names for IDs, and null where a field is omitted. */
  function caseShape(body: Dashboard) {
    const product = <T extends { productId: string; unit?: string }>({ productId, unit, ...rest }: T) => {
      expect(names.get(productId)).toBe(rest["product" as keyof typeof rest]);
      return { ...rest, unit: unit ?? null };
    };
    const insights = body.insights.map(({ id, metadata, ...insight }) => {
      expect(id).toEqual(expect.any(String));
      const productId = metadata?.productId as string | undefined;
      return { ...insight, metadata: metadata ? { ...metadata, ...(productId && { productId: names.get(productId) }) } : null };
    });
    return {
      totalEntries: body.totalEntries,
      today: { ...body.today, items: body.today.items.map(product) },
      week: body.week,
      topProducts: body.topProducts.map(product),
      nextDay: body.nextDayForecast
        ? {
            ...body.nextDayForecast,
            holiday: body.nextDayForecast.holiday ?? null,
            forecasts: body.nextDayForecast.forecasts.map((f) => ({ ...product(f), trend: f.trend ?? null })),
          }
        : null,
      weekAhead: body.weekAheadForecast?.map(product) ?? null,
      insights,
    };
  }

  it("matches the Legacy API's figures, forecasts and template Insights", async () => {
    await seedCases(fx.alpha.businessId);

    const body = await dashboard();

    expect(caseShape(body)).toEqual(C.expected);
    expect(body.insightsGeneratedAt).toBe(C.now);
    // No reply queued: the call fails as `upstream` and the templates answer.
    expect(llm.calls).toHaveLength(1);
  });

  it("sends Claude the week's figures and stores its Insights in the order generated", async () => {
    await seedCases(fx.alpha.businessId);
    llm.replyJson(C.llm.reply);

    const body = await dashboard();

    expect(llm.calls).toEqual([
      {
        model: expect.any(String),
        system: INSIGHT_SYSTEM_PROMPT,
        messages: [{ role: "user", content: C.llm.userMessage }],
        maxTokens: C.llm.maxTokens,
        timeoutMs: expect.any(Number),
      },
    ]);
    expect(caseShape(body).insights).toEqual(C.llm.expected);
  });

  it("generates Insights once a Business date and reads them back after that", async () => {
    await seedCases(fx.alpha.businessId);
    llm.replyJson(C.llm.reply);
    const first = await dashboard();

    clock.set(new Date(Date.parse(C.now) + 3 * 3_600_000));
    const second = await dashboard();

    expect(llm.calls).toHaveLength(1);
    expect(second.insights).toEqual(first.insights);
    expect(second.insightsGeneratedAt).toBe(first.insightsGeneratedAt);

    // The next day in Melbourne starts afresh.
    llm.replyJson([{ type: "SUMMARY", headline: "A new day" }]);
    clock.set(new Date("2026-12-23T13:30:00.000Z"));
    const nextDay = await dashboard();
    expect(llm.calls).toHaveLength(2);
    expect(nextDay.insights.map((i) => i.content)).toEqual(["A new day"]);
  });

  it("omits the forecasts below the minimum number of Sales entries", async () => {
    await seedCases(fx.alpha.businessId, C.entries.slice(0, C.minEntriesForForecasts - 1));

    const body = await dashboard();

    expect(body.totalEntries).toBe(C.minEntriesForForecasts - 1);
    expect(body).not.toHaveProperty("nextDayForecast");
    expect(body).not.toHaveProperty("weekAheadForecast");
  });

  it("gives an empty dashboard, without calling Claude, before the first Sales entry", async () => {
    const body = await dashboard();

    expect(body).toEqual({
      totalEntries: 0,
      today: { date: "2026-12-23", totalQuantity: 0, items: [] },
      week: {
        totalQuantity: 0,
        previousWeekQuantity: 0,
        changePercent: 0,
        days: C.expected.week.days.map(({ date }) => ({ date, quantity: 0 })),
      },
      topProducts: [],
      insights: [],
      insightsGeneratedAt: C.now,
    });
    expect(llm.calls).toHaveLength(0);
    expect(await prisma.dailyInsight.count()).toBe(0);
  });

  it("reads only the session's Business", async () => {
    // Beta has the case's sales; alpha has none.
    await seedCases(fx.beta.businessId);

    const alpha = await dashboard(fx.alpha.cookie);

    expect(alpha.totalEntries).toBe(0);
    expect(alpha.topProducts).toEqual([]);
    expect(alpha).not.toHaveProperty("nextDayForecast");
    expect(alpha.insights).toEqual([]);
    expect(await prisma.dailyInsight.count()).toBe(0);

    // Beta's Insights are stored for beta, and alpha still doesn't see them.
    const beta = await dashboard(fx.beta.cookie);
    expect(beta.totalEntries).toBe(C.entries.length);
    expect(await prisma.dailyInsight.count({ where: { businessId: { not: fx.beta.businessId } } })).toBe(0);
    expect((await dashboard(fx.alpha.cookie)).insights).toEqual([]);
  });

  it("answers 401 without a session and 403 before onboarding", async () => {
    await request(app.getHttpServer()).get("/dashboard").expect(401);
    const res = await request(app.getHttpServer()).get("/dashboard").set("Cookie", fx.newcomer.cookie).expect(403);
    expect(res.body.code).toBe("BUSINESS_REQUIRED");
  });
});
