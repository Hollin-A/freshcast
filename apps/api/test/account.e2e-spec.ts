import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaService } from "../src/database/prisma.service.js";
import { type BusinessFixture, type Fixtures, seedFixtures } from "./fixtures.js";
import { createE2eApp, resetDatabase, sessionCookie } from "./harness.js";

// DELETE /me (#36): deletes the session's account with everything it owns,
// keeps the Legacy DELETE /api/account behaviour of refusing the Demo
// account, and never touches another Vendor's rows.

describe("Account (e2e)", () => {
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

  /** A Sales entry with an item, an insight, a forecast and Auth.js rows, so every table a Business reaches has a row. */
  async function seedEverything({ userId, businessId, productId }: BusinessFixture): Promise<void> {
    const date = new Date("2026-12-01");
    await prisma.salesEntry.create({ data: { businessId, date, items: { create: { productId, quantity: 4, unit: "kg" } } } });
    await prisma.dailyInsight.create({ data: { businessId, date, type: "SUMMARY", content: "A good day" } });
    await prisma.demandForecast.create({
      data: { businessId, productId, forecastDate: date, predictedQuantity: 5, confidence: 0.8 },
    });
    await prisma.account.create({
      data: { userId, type: "oauth", provider: "google", providerAccountId: `google-${userId}` },
    });
    await prisma.session.create({
      data: { userId, sessionToken: `token-${userId}`, expires: new Date("2027-01-01") },
    });
  }

  /** Rows each table holds for a user, through their Business where the table is Business-owned. */
  async function rowsOf(userId: string) {
    const business = { business: { userId } };
    return {
      user: await prisma.user.count({ where: { id: userId } }),
      account: await prisma.account.count({ where: { userId } }),
      session: await prisma.session.count({ where: { userId } }),
      business: await prisma.business.count({ where: { userId } }),
      product: await prisma.product.count({ where: business }),
      salesEntry: await prisma.salesEntry.count({ where: business }),
      salesItem: await prisma.salesItem.count({ where: { salesEntry: business } }),
      dailyInsight: await prisma.dailyInsight.count({ where: business }),
      demandForecast: await prisma.demandForecast.count({ where: business }),
    };
  }

  const everyTableOnce = {
    user: 1,
    account: 1,
    session: 1,
    business: 1,
    product: 1,
    salesEntry: 1,
    salesItem: 1,
    dailyInsight: 1,
    demandForecast: 1,
  };

  it("deletes the Vendor's account and everything it owns, and answers 204 with no body", async () => {
    await seedEverything(fx.alpha);
    await seedEverything(fx.beta);
    expect(await rowsOf(fx.alpha.userId)).toEqual(everyTableOnce);

    const res = await http().delete("/me").set("Cookie", fx.alpha.cookie).expect(204);

    expect(res.text).toBe("");
    expect(Object.values(await rowsOf(fx.alpha.userId)).every((count) => count === 0)).toBe(true);
    expect(await rowsOf(fx.beta.userId)).toEqual(everyTableOnce);
  });

  it("ends the session: the same cookie then answers 401", async () => {
    await http().delete("/me").set("Cookie", fx.alpha.cookie).expect(204);

    await http().get("/me/business").set("Cookie", fx.alpha.cookie).expect(401);
    await http().delete("/me").set("Cookie", fx.alpha.cookie).expect(401);
  });

  it("deletes a Vendor who hasn't finished onboarding", async () => {
    await http().delete("/me").set("Cookie", fx.newcomer.cookie).expect(204);

    expect(await prisma.user.count({ where: { id: fx.newcomer.userId } })).toBe(0);
    expect(await prisma.business.count()).toBe(2);
  });

  it("answers 422 DEMO_ACCOUNT_PROTECTED for the Demo account, and deletes nothing", async () => {
    await prisma.user.update({ where: { id: fx.alpha.userId }, data: { isDemo: true } });
    await seedEverything(fx.alpha);

    const res = await http().delete("/me").set("Cookie", fx.alpha.cookie).expect(422);

    expect(res.body).toMatchObject({ code: "DEMO_ACCOUNT_PROTECTED", status: 422 });
    expect(await rowsOf(fx.alpha.userId)).toEqual(everyTableOnce);
  });

  it("deletes only the session's account, whatever the request carries", async () => {
    await http()
      .delete(`/me?userId=${fx.beta.userId}`)
      .set("Cookie", fx.alpha.cookie)
      .send({ userId: fx.beta.userId })
      .expect(204);

    expect(await prisma.user.count({ where: { id: fx.beta.userId } })).toBe(1);
    expect(await prisma.user.count({ where: { id: fx.alpha.userId } })).toBe(0);
  });

  it("answers 401 without a session, or for a cookie whose user doesn't exist", async () => {
    await http().delete("/me").expect(401);
    await http().delete("/me").set("Cookie", await sessionCookie("no-such-user")).expect(401);
    expect(await prisma.user.count()).toBe(3);
  });
});
