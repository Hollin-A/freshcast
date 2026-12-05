import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaService } from "../src/database/prisma.service.js";
import { type Fixtures, seedFixtures } from "./fixtures.js";
import { createE2eApp, resetDatabase } from "./harness.js";

// GET and POST /me/business (#36): the ADR-023 contract, validation, the
// Legacy POST /api/business behaviour onboarding keeps, and that a Vendor
// only ever reads or creates their own Business.

describe("Business (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());

  const onboarding = {
    name: "Newcomer Market",
    type: "MARKET_STALL",
    timezone: "Australia/Sydney",
    products: [{ name: "Eggs", defaultUnit: "dozen" }, { name: "Honey" }],
  };

  describe("GET /me/business", () => {
    it("returns the session's Business", async () => {
      const res = await http().get("/me/business").set("Cookie", fx.alpha.cookie).expect(200);

      expect(res.body).toEqual({
        id: fx.alpha.businessId,
        name: "alpha Market",
        type: "PRODUCE_SELLER",
        locale: "en",
        timezone: "Australia/Melbourne",
        region: "AU-VIC",
      });
    });

    it("answers 401 without a session and 403 BUSINESS_REQUIRED before onboarding", async () => {
      await http().get("/me/business").expect(401);
      const res = await http().get("/me/business").set("Cookie", fx.newcomer.cookie).expect(403);
      expect(res.body.code).toBe("BUSINESS_REQUIRED");
    });
  });

  describe("POST /me/business", () => {
    it("creates the Vendor's onboarded Business with its Products, names cleaned and units normalised", async () => {
      const res = await http()
        .post("/me/business")
        .set("Cookie", fx.newcomer.cookie)
        .send({ ...onboarding, name: " <b>Newcomer</b> Market ", products: [{ name: "<i>Eggs</i>", defaultUnit: "Kilos" }] })
        .expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        name: "Newcomer Market",
        type: "MARKET_STALL",
        locale: "en",
        timezone: "Australia/Sydney",
        region: "AU-VIC",
      });
      const row = await prisma.business.findUniqueOrThrow({
        where: { id: res.body.id },
        include: { products: { select: { name: true, defaultUnit: true, isActive: true } } },
      });
      expect(row).toMatchObject({ userId: fx.newcomer.userId, onboarded: true });
      expect(row.products).toEqual([{ name: "Eggs", defaultUnit: "kg", isActive: true }]);
    });

    it("defaults locale to en and timezone to UTC, and stores no unit when none is sent", async () => {
      const res = await http()
        .post("/me/business")
        .set("Cookie", fx.newcomer.cookie)
        .send({ name: "Stall", type: "OTHER", products: [{ name: "Honey" }] })
        .expect(201);

      expect(res.body).toMatchObject({ locale: "en", timezone: "UTC" });
      const product = await prisma.product.findFirstOrThrow({ where: { businessId: res.body.id } });
      expect(product.defaultUnit).toBeNull();
    });

    it("lets the new Business use the API straight away", async () => {
      await http().post("/me/business").set("Cookie", fx.newcomer.cookie).send(onboarding).expect(201);

      const business = await http().get("/me/business").set("Cookie", fx.newcomer.cookie).expect(200);
      expect(business.body.name).toBe("Newcomer Market");
      const products = await http().get("/products").set("Cookie", fx.newcomer.cookie).expect(200);
      expect(products.body.map((p: { name: string }) => p.name)).toEqual(["Eggs", "Honey"]);
    });

    it("answers 409 when the Vendor already has a Business, and changes nothing", async () => {
      const res = await http().post("/me/business").set("Cookie", fx.alpha.cookie).send(onboarding).expect(409);

      expect(res.body.code).toBe("CONFLICT");
      const business = await prisma.business.findUniqueOrThrow({
        where: { id: fx.alpha.businessId },
        include: { products: { select: { name: true } } },
      });
      expect(business).toMatchObject({ name: "alpha Market", products: [{ name: "Tomatoes" }] });
      expect(await prisma.business.count()).toBe(2);
    });

    it("creates only one Business for concurrent requests", async () => {
      const statuses = await Promise.all(
        [1, 2, 3].map(async () => (await http().post("/me/business").set("Cookie", fx.newcomer.cookie).send(onboarding)).status)
      );

      expect(statuses.sort()).toEqual([201, 409, 409]);
      expect(await prisma.business.count({ where: { userId: fx.newcomer.userId } })).toBe(1);
    });

    it("ignores a userId in the body", async () => {
      await http()
        .post("/me/business")
        .set("Cookie", fx.newcomer.cookie)
        .send({ ...onboarding, userId: fx.alpha.userId })
        .expect(201);

      expect(await prisma.business.count({ where: { userId: fx.newcomer.userId } })).toBe(1);
      expect(await prisma.business.count({ where: { userId: fx.alpha.userId } })).toBe(1);
    });

    it("answers 401 without a session", async () => {
      await http().post("/me/business").send(onboarding).expect(401);
    });

    it("answers 400 for an unknown timezone", async () => {
      const res = await http()
        .post("/me/business")
        .set("Cookie", fx.newcomer.cookie)
        .send({ ...onboarding, timezone: "Mars/Olympus_Mons" })
        .expect(400);
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", errors: { timezone: ["Unknown timezone"] } });
    });

    it("answers 400 for Product names that match once HTML is stripped", async () => {
      const res = await http()
        .post("/me/business")
        .set("Cookie", fx.newcomer.cookie)
        .send({ ...onboarding, products: [{ name: "Eggs" }, { name: "<b>Eggs</b>" }] })
        .expect(400);
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", errors: { products: ["Product names must be different"] } });
      expect(await prisma.business.count()).toBe(2);
    });

    it("answers 400 for an invalid body", async () => {
      const res = await http()
        .post("/me/business")
        .set("Cookie", fx.newcomer.cookie)
        .send({ name: "", type: "FLORIST", products: [] })
        .expect(400);
      expect(res.body).toMatchObject({
        code: "VALIDATION_ERROR",
        errors: { name: expect.any(Array), type: expect.any(Array), products: expect.any(Array) },
      });
    });

    it("answers 400 for more than 10 Products", async () => {
      const products = Array.from({ length: 11 }, (_, i) => ({ name: `Product ${i}` }));
      const res = await http()
        .post("/me/business")
        .set("Cookie", fx.newcomer.cookie)
        .send({ ...onboarding, products })
        .expect(400);
      expect(res.body.errors).toHaveProperty("products");
    });
  });
});
