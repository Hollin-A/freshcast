import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BusinessDate } from "../src/calendar/business-date.js";
import { FixedClock } from "../src/calendar/clock.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import { type Fixtures, seedFixtures } from "./fixtures.js";
import { createE2eApp, resetDatabase } from "./harness.js";
import { EXPORT_CASES, normaliseSpaces } from "./sales-export.cases.js";

// GET /sales, POST /sales, DELETE /sales/:id and GET /sales/export (#37):
// the ADR-023 contract, validation, isolation from another Business, and
// the Legacy API's defaults and CSV (characterisation cases in
// sales-export.cases.ts).

/** 00:30 on 2026-11-22 in Melbourne (alpha), still the 21st in UTC and in Perth (beta). */
const NOW = "2026-11-21T13:30:00.000Z";
const ALPHA_TODAY = "2026-11-22";

describe("Sales (e2e)", () => {
  const clock = new FixedClock(new Date(NOW));
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp({ clock }));
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());

  /** A Sales entry of one Sales item of the Business's Tomatoes. */
  const addEntry = (
    business: { businessId: string; productId: string },
    date: string,
    data: { quantity?: number; createdAt?: string } = {}
  ) =>
    prisma.salesEntry.create({
      data: {
        businessId: business.businessId,
        date: BusinessDate.toDbDate(BusinessDate.parse(date)),
        ...(data.createdAt && { createdAt: new Date(data.createdAt) }),
        items: { create: { productId: business.productId, quantity: data.quantity ?? 1, unit: "kg" } },
      },
      select: { id: true },
    });

  const shift = (days: number) => BusinessDate.addDays(BusinessDate.parse(ALPHA_TODAY), days);

  describe("POST /sales", () => {
    const body = (productId: string, data: object = {}) => ({
      date: ALPHA_TODAY,
      inputMethod: "NATURAL_LANGUAGE",
      rawInput: " sold <b>12kg</b> tomatoes ",
      items: [{ productId, quantity: 12, unit: "kg" }],
      ...data,
    });

    it("saves a Sales entry for the Business's today, while UTC is still yesterday", async () => {
      const res = await http().post("/sales").set("Cookie", fx.alpha.cookie).send(body(fx.alpha.productId)).expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        date: ALPHA_TODAY,
        inputMethod: "NATURAL_LANGUAGE",
        rawInput: "sold 12kg tomatoes",
        createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
        items: [{ id: expect.any(String), quantity: 12, unit: "kg", product: { id: fx.alpha.productId, name: "Tomatoes" } }],
      });
      const row = await prisma.salesEntry.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(row.businessId).toBe(fx.alpha.businessId);
    });

    it("omits rawInput and units that are unset", async () => {
      const res = await http()
        .post("/sales")
        .set("Cookie", fx.alpha.cookie)
        .send(body(fx.alpha.productId, { inputMethod: "MANUAL", rawInput: null, items: [{ productId: fx.alpha.productId, quantity: 2.5 }] }))
        .expect(201);

      expect(res.body).not.toHaveProperty("rawInput");
      expect(res.body.items).toEqual([{ id: expect.any(String), quantity: 2.5, product: { id: fx.alpha.productId, name: "Tomatoes" } }]);
    });

    it("answers 422 DATE_IN_FUTURE for a date after the Business's today, and saves nothing", async () => {
      const res = await http()
        .post("/sales")
        .set("Cookie", fx.alpha.cookie)
        .send(body(fx.alpha.productId, { date: shift(1) }))
        .expect(422);

      expect(res.body).toMatchObject({ code: "DATE_IN_FUTURE", status: 422, detail: expect.any(String) });
      expect(await prisma.salesEntry.count()).toBe(0);
    });

    it("uses each Business's own today", async () => {
      // 2026-11-22 is today in Melbourne but tomorrow in Perth.
      const res = await http().post("/sales").set("Cookie", fx.beta.cookie).send(body(fx.beta.productId)).expect(422);
      expect(res.body.code).toBe("DATE_IN_FUTURE");
    });

    it("answers 400 for another Business's Product ID, and saves nothing", async () => {
      const res = await http().post("/sales").set("Cookie", fx.alpha.cookie).send(body(fx.beta.productId)).expect(400);

      expect(res.body).toMatchObject({
        code: "VALIDATION_ERROR",
        errors: { items: [`Unknown Product ID: ${fx.beta.productId}`] },
      });
      expect(await prisma.salesEntry.count()).toBe(0);
    });

    it("answers 400 for an invalid body", async () => {
      const res = await http()
        .post("/sales")
        .set("Cookie", fx.alpha.cookie)
        .send(body(fx.alpha.productId, { date: "22/11/2026", items: [] }))
        .expect(400);

      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", errors: { date: expect.any(Array), items: expect.any(Array) } });
    });

    it("answers 401 without a session and 403 before onboarding", async () => {
      await http().post("/sales").send(body(fx.alpha.productId)).expect(401);
      const res = await http().post("/sales").set("Cookie", fx.newcomer.cookie).send(body(fx.alpha.productId)).expect(403);
      expect(res.body.code).toBe("BUSINESS_REQUIRED");
    });
  });

  describe("GET /sales", () => {
    it("lists the newest date first, then the latest saved, and only the session's Business's", async () => {
      const older = await addEntry(fx.alpha, shift(-2));
      const earlier = await addEntry(fx.alpha, shift(-1), { createdAt: "2026-11-20T01:00:00.000Z" });
      const later = await addEntry(fx.alpha, shift(-1), { createdAt: "2026-11-20T05:00:00.000Z" });
      await addEntry(fx.beta, shift(-1));

      const res = await http().get("/sales").set("Cookie", fx.alpha.cookie).expect(200);

      expect(res.body.items.map((e: { id: string }) => e.id)).toEqual([later.id, earlier.id, older.id]);
      expect(res.body.meta).toEqual({ total: 3, limit: 20, offset: 0 });
      expect(res.body.items[0]).toEqual({
        id: later.id,
        date: shift(-1),
        inputMethod: "MANUAL",
        createdAt: "2026-11-20T05:00:00.000Z",
        items: [{ id: expect.any(String), quantity: 1, unit: "kg", product: { id: fx.alpha.productId, name: "Tomatoes" } }],
      });
    });

    it("defaults to the 30 days before the Business's today, to today (Legacy default)", async () => {
      const first = await addEntry(fx.alpha, shift(-30));
      await addEntry(fx.alpha, shift(-31));
      const today = await addEntry(fx.alpha, ALPHA_TODAY);

      const res = await http().get("/sales").set("Cookie", fx.alpha.cookie).expect(200);

      expect(res.body.items.map((e: { id: string }) => e.id)).toEqual([today.id, first.id]);
    });

    it("sends 20 Sales entries a page by default (Legacy default)", async () => {
      for (let day = 0; day < 21; day++) await addEntry(fx.alpha, shift(-day));

      const res = await http().get("/sales").set("Cookie", fx.alpha.cookie).expect(200);

      expect(res.body.items).toHaveLength(20);
      expect(res.body.meta).toEqual({ total: 21, limit: 20, offset: 0 });
    });

    it("reads the window and page asked for", async () => {
      for (let day = 0; day < 6; day++) await addEntry(fx.alpha, shift(-day));

      const res = await http()
        .get(`/sales?from=${shift(-4)}&to=${shift(-1)}&limit=2&offset=1`)
        .set("Cookie", fx.alpha.cookie)
        .expect(200);

      expect(res.body.items.map((e: { date: string }) => e.date)).toEqual([shift(-2), shift(-3)]);
      expect(res.body.meta).toEqual({ total: 4, limit: 2, offset: 1 });
    });

    it("finds nothing when the window ends before it starts", async () => {
      await addEntry(fx.alpha, shift(-1));
      const res = await http().get(`/sales?from=${shift(-1)}&to=${shift(-2)}`).set("Cookie", fx.alpha.cookie).expect(200);
      expect(res.body).toEqual({ items: [], meta: { total: 0, limit: 20, offset: 0 } });
    });

    it.each(["limit=0", "limit=101", "limit=ten", "offset=-1", "from=2026-11-31", "to=yesterday"])(
      "answers 400 for %s",
      async (query) => {
        const res = await http().get(`/sales?${query}`).set("Cookie", fx.alpha.cookie).expect(400);
        expect(res.body.code).toBe("VALIDATION_ERROR");
        expect(Object.keys(res.body.errors)).toEqual([query.split("=")[0]]);
      }
    );

    it("answers 401 without a session", async () => {
      await http().get("/sales").expect(401);
    });
  });

  describe("DELETE /sales/:id", () => {
    it("deletes the Sales entry and its Sales items", async () => {
      const { id } = await addEntry(fx.alpha, ALPHA_TODAY);

      await http().delete(`/sales/${id}`).set("Cookie", fx.alpha.cookie).expect(204, "");

      expect(await prisma.salesEntry.count()).toBe(0);
      expect(await prisma.salesItem.count()).toBe(0);
    });

    it("answers 404 for another Business's Sales entry, and leaves it", async () => {
      const { id } = await addEntry(fx.beta, "2026-11-21");

      const res = await http().delete(`/sales/${id}`).set("Cookie", fx.alpha.cookie).expect(404);

      expect(res.body.code).toBe("NOT_FOUND");
      expect(await prisma.salesEntry.count({ where: { id } })).toBe(1);
    });

    it("answers 404 for an unknown ID", async () => {
      await http().delete("/sales/nope").set("Cookie", fx.alpha.cookie).expect(404);
    });

    it("answers 401 without a session", async () => {
      await http().delete("/sales/nope").expect(401);
    });
  });

  describe("GET /sales/export", () => {
    it("matches the Legacy API's CSV for the characterisation cases", async () => {
      // alpha's timezone is the cases' timezone (Australia/Melbourne).
      const ids = new Map<string, string>();
      for (const { name, defaultUnit } of EXPORT_CASES.products) {
        const product = await prisma.product.create({ data: { businessId: fx.alpha.businessId, name, defaultUnit } });
        ids.set(name, product.id);
      }
      for (const entry of EXPORT_CASES.entries) {
        await prisma.salesEntry.create({
          data: {
            businessId: fx.alpha.businessId,
            date: BusinessDate.toDbDate(BusinessDate.parse(entry.date)),
            createdAt: new Date(entry.createdAt),
            inputMethod: entry.inputMethod,
            items: {
              create: entry.items.map(({ product, quantity, unit }) => ({ productId: ids.get(product)!, quantity, unit })),
            },
          },
        });
      }
      // Another Business's sales in the same window stay out.
      await addEntry(fx.beta, "2026-11-19");

      const { from, to } = EXPORT_CASES.query;
      const res = await http()
        .get(`/sales/export?from=${from}&to=${to}`)
        .set("Cookie", fx.alpha.cookie)
        .buffer(true)
        .parse((response, done) => {
          let text = "";
          response.on("data", (chunk: Buffer) => (text += chunk.toString("utf8")));
          response.on("end", () => done(null, text));
        })
        .expect(200);

      expect(res.headers["content-type"]).toMatch(/^text\/csv/);
      expect(res.headers["content-disposition"]).toBe(EXPORT_CASES.expected.contentDisposition);
      expect(normaliseSpaces(res.body as string)).toBe(EXPORT_CASES.expected.lines.join("\n"));
    });

    it("defaults to the 30 days before the Business's today, to today", async () => {
      const res = await http().get("/sales/export").set("Cookie", fx.alpha.cookie).expect(200);

      expect(res.headers["content-disposition"]).toBe(
        `attachment; filename="freshcast-sales-${shift(-30)}-to-${ALPHA_TODAY}.csv"`
      );
    });

    it("answers 400 for an invalid date and 401 without a session", async () => {
      const res = await http().get("/sales/export?from=soon").set("Cookie", fx.alpha.cookie).expect(400);
      expect(res.body.errors).toHaveProperty("from");
      await http().get("/sales/export").expect(401);
    });
  });
});
