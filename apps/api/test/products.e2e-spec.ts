import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BusinessDate } from "../src/calendar/business-date.js";
import { FixedClock } from "../src/calendar/clock.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import { type Fixtures, seedFixtures } from "./fixtures.js";
import { createE2eApp, resetDatabase } from "./harness.js";
import { TREND_CASES } from "./product-trends.cases.js";

// GET /products, POST /products and PATCH /products/:id (#36): the ADR-023
// contract, validation, isolation from another Business, and the Legacy
// API's 7-day figures (characterisation cases shared with apps/web).

describe("Products (e2e)", () => {
  const clock = new FixedClock(new Date(TREND_CASES.now));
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

  const addProduct = (businessId: string, name: string, data: { defaultUnit?: string | null; isActive?: boolean } = {}) =>
    prisma.product.create({ data: { businessId, name, ...data }, select: { id: true } });

  describe("GET /products", () => {
    it("matches the Legacy API's 7-day figures for every characterisation case", async () => {
      // alpha's timezone is the cases' timezone (Australia/Melbourne).
      const ids = new Map<string, string>();
      for (const { name, defaultUnit, isActive } of TREND_CASES.products) {
        ids.set(name, (await addProduct(fx.alpha.businessId, name, { defaultUnit, isActive })).id);
      }
      for (const { date, product, quantity } of TREND_CASES.sales) {
        await prisma.salesEntry.create({
          data: {
            businessId: fx.alpha.businessId,
            date: BusinessDate.toDbDate(BusinessDate.parse(date)),
            items: { create: { productId: ids.get(product)!, quantity } },
          },
        });
      }

      const res = await http().get("/products?active=false").set("Cookie", fx.alpha.cookie).expect(200);

      const byName = new Map<string, { avgPerDay?: number; trend?: number }>(
        res.body.map((p: { name: string; avgPerDay?: number; trend?: number }) => [p.name, p])
      );
      const actual = Object.fromEntries(
        TREND_CASES.products.map(({ name }) => {
          const p = byName.get(name)!;
          return [name, p.avgPerDay === undefined ? null : { avgPerDay: p.avgPerDay, trend: p.trend }];
        })
      );
      expect(actual).toEqual(TREND_CASES.expected);
    });

    it("lists active Products by name, without unset fields, and only the session's Business's", async () => {
      await addProduct(fx.alpha.businessId, "Apples");
      await addProduct(fx.alpha.businessId, "Zucchini", { isActive: false });

      const res = await http().get("/products").set("Cookie", fx.alpha.cookie).expect(200);

      expect(res.body).toEqual([
        { id: expect.any(String), name: "Apples", isActive: true },
        { id: fx.alpha.productId, name: "Tomatoes", defaultUnit: "kg", isActive: true },
      ]);
    });

    it("includes inactive Products with active=false", async () => {
      await addProduct(fx.alpha.businessId, "Zucchini", { isActive: false });

      const res = await http().get("/products?active=false").set("Cookie", fx.alpha.cookie).expect(200);

      expect(res.body.map((p: { name: string }) => p.name)).toEqual(["Tomatoes", "Zucchini"]);
    });

    it("answers 400 for an invalid active parameter", async () => {
      const res = await http().get("/products?active=maybe").set("Cookie", fx.alpha.cookie).expect(400);
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", errors: { active: expect.any(Array) } });
    });

    it("answers 401 without a session and 403 before onboarding", async () => {
      await http().get("/products").expect(401);
      const res = await http().get("/products").set("Cookie", fx.newcomer.cookie).expect(403);
      expect(res.body.code).toBe("BUSINESS_REQUIRED");
    });
  });

  describe("POST /products", () => {
    it("creates a Product with its name cleaned and its unit normalised", async () => {
      const res = await http()
        .post("/products")
        .set("Cookie", fx.alpha.cookie)
        .send({ name: "  <b>Eggs</b> ", defaultUnit: "Kilos" })
        .expect(201);

      expect(res.body).toEqual({ id: expect.any(String), name: "Eggs", defaultUnit: "kg", isActive: true });
      const row = await prisma.product.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(row.businessId).toBe(fx.alpha.businessId);
    });

    it("omits the unit when none is sent", async () => {
      const res = await http().post("/products").set("Cookie", fx.alpha.cookie).send({ name: "Eggs" }).expect(201);
      expect(res.body).toEqual({ id: expect.any(String), name: "Eggs", isActive: true });
    });

    it("answers 409 when the Business has a Product with that name", async () => {
      const res = await http().post("/products").set("Cookie", fx.alpha.cookie).send({ name: "Tomatoes" }).expect(409);
      expect(res.body.code).toBe("CONFLICT");
    });

    it("allows a name another Business uses", async () => {
      await http().post("/products").set("Cookie", fx.beta.cookie).send({ name: "Eggs" }).expect(201);
      await http().post("/products").set("Cookie", fx.alpha.cookie).send({ name: "Eggs" }).expect(201);
    });

    it("answers 400 for an invalid body", async () => {
      const res = await http()
        .post("/products")
        .set("Cookie", fx.alpha.cookie)
        .send({ name: "", defaultUnit: "x".repeat(21) })
        .expect(400);
      expect(res.body).toMatchObject({
        code: "VALIDATION_ERROR",
        errors: { name: expect.any(Array), defaultUnit: expect.any(Array) },
      });
    });
  });

  describe("PATCH /products/:id", () => {
    it("changes only the fields sent", async () => {
      const res = await http()
        .patch(`/products/${fx.alpha.productId}`)
        .set("Cookie", fx.alpha.cookie)
        .send({ name: "<i>Roma tomatoes</i>", isActive: false })
        .expect(200);

      expect(res.body).toEqual({ id: fx.alpha.productId, name: "Roma tomatoes", defaultUnit: "kg", isActive: false });
    });

    it("clears the unit when defaultUnit is empty", async () => {
      const res = await http()
        .patch(`/products/${fx.alpha.productId}`)
        .set("Cookie", fx.alpha.cookie)
        .send({ defaultUnit: "" })
        .expect(200);
      expect(res.body).toEqual({ id: fx.alpha.productId, name: "Tomatoes", isActive: true });
    });

    it("returns the Product unchanged for an empty body", async () => {
      const res = await http().patch(`/products/${fx.alpha.productId}`).set("Cookie", fx.alpha.cookie).send({}).expect(200);
      expect(res.body).toEqual({ id: fx.alpha.productId, name: "Tomatoes", defaultUnit: "kg", isActive: true });
    });

    it("answers 409 when renaming to another of the Business's Products", async () => {
      await addProduct(fx.alpha.businessId, "Eggs");
      const res = await http()
        .patch(`/products/${fx.alpha.productId}`)
        .set("Cookie", fx.alpha.cookie)
        .send({ name: "Eggs" })
        .expect(409);
      expect(res.body.code).toBe("CONFLICT");
    });

    it("answers 404 for another Business's Product and leaves it unchanged", async () => {
      const res = await http()
        .patch(`/products/${fx.beta.productId}`)
        .set("Cookie", fx.alpha.cookie)
        .send({ name: "Taken", isActive: false })
        .expect(404);

      expect(res.body.code).toBe("NOT_FOUND");
      const row = await prisma.product.findUniqueOrThrow({ where: { id: fx.beta.productId } });
      expect(row).toMatchObject({ name: "Tomatoes", isActive: true, businessId: fx.beta.businessId });
    });

    it("answers 404 for an unknown ID", async () => {
      await http().patch("/products/nope").set("Cookie", fx.alpha.cookie).send({ isActive: false }).expect(404);
    });

    it("answers 400 for an invalid body", async () => {
      const res = await http()
        .patch(`/products/${fx.alpha.productId}`)
        .set("Cookie", fx.alpha.cookie)
        .send({ isActive: "yes" })
        .expect(400);
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", errors: { isActive: expect.any(Array) } });
    });
  });
});
