import { Writable } from "node:stream";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaService } from "../src/database/prisma.service.js";
import { FakeLlmAdapter } from "../src/llm/fake-llm.adapter.js";
import { PARSER_MAX_TOKENS, PARSER_SYSTEM_PROMPT } from "../src/sales/llm-sales-parser.js";
import { type Fixtures, seedFixtures } from "./fixtures.js";
import { createE2eApp, resetDatabase } from "./harness.js";

// POST /sales/parse (#38): Claude first, the rule-based parser for every
// failure reason, only the Business's active Products, validation, the
// costly rate limit, and the llm.call line tagged with the Business. The
// reply mapping's characterisation cases are in sales-parse.cases.ts.

const TEXT = "sold 12kg tomatoes and 3 halloumi";

/** What the rule-based parser makes of TEXT for alpha, whose only active Product is Tomatoes. */
const ruleBased = (tomatoesId: string) => ({
  parsed: [
    { rawText: "12kg tomatoes", product: "Tomatoes", productId: tomatoesId, quantity: 12, unit: "kg", matched: true },
    { rawText: "3 halloumi", product: "Halloumi", productId: null, quantity: 3, unit: null, matched: false },
  ],
  unmatched: ["Halloumi"],
  parseMethod: "rule-based",
});

describe("Sales parsing (e2e)", () => {
  const llm = new FakeLlmAdapter();
  const lines: Record<string, unknown>[] = [];
  const logs = new Writable({
    write(chunk: Buffer, _encoding, done) {
      for (const line of chunk.toString().split("\n").filter(Boolean)) lines.push(JSON.parse(line));
      done();
    },
  });
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp({ llm, logs }));
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
    // Inactive, so neither parser offers it; and another Business's Product.
    await prisma.product.create({ data: { businessId: fx.alpha.businessId, name: "Bread", defaultUnit: "loaves", isActive: false } });
    await prisma.product.create({ data: { businessId: fx.beta.businessId, name: "Halloumi", defaultUnit: "pieces" } });
    llm.calls.length = 0;
    lines.length = 0;
  });

  afterAll(async () => {
    await app?.close();
  });

  const parse = (body: object, cookie = fx.alpha.cookie) =>
    request(app.getHttpServer()).post("/sales/parse").set("Cookie", cookie).send(body);

  it("parses with Claude, matching the Business's active Products", async () => {
    llm.replyJson([
      { product: "tomatoes", quantity: 12, unit: "kg", status: "ok" },
      { product: "Halloumi", quantity: null, unit: null, status: "ambiguous", clarification: "How many?" },
    ]);

    const res = await parse({ text: TEXT }).expect(200);

    expect(res.body).toEqual({
      parsed: [
        { rawText: "12kg tomatoes", product: "Tomatoes", productId: fx.alpha.productId, quantity: 12, unit: "kg", matched: true, status: "ok" },
        { rawText: "? Halloumi", product: "Halloumi", productId: null, quantity: 0, unit: null, matched: false, status: "ambiguous", clarification: "How many?" },
      ],
      unmatched: ["Halloumi"],
      parseMethod: "llm",
    });
    expect(llm.calls).toEqual([
      {
        model: expect.any(String),
        system: PARSER_SYSTEM_PROMPT,
        messages: [{ role: "user", content: `Known products: Tomatoes (kg)\n\nSales input: "${TEXT}"` }],
        maxTokens: PARSER_MAX_TOKENS,
        timeoutMs: expect.any(Number),
      },
    ]);
  });

  it.each([
    ["unconfigured", (fake: FakeLlmAdapter) => fake.unconfigured()],
    ["upstream", (fake: FakeLlmAdapter) => fake.fail()],
    ["invalid_output (not JSON)", (fake: FakeLlmAdapter) => fake.reply("Here are your sales!")],
    ["invalid_output (not a list)", (fake: FakeLlmAdapter) => fake.replyJson({ parsed: [] })],
    ["refused", (fake: FakeLlmAdapter) => fake.refuse()],
  ])("falls back to the rule-based parser when Claude's call is %s", async (_reason, queue) => {
    queue(llm);

    const res = await parse({ text: TEXT }).expect(200);

    expect(res.body).toEqual(ruleBased(fx.alpha.productId));
    expect(llm.calls).toHaveLength(1);
  });

  it("tags the llm.call line with the Business, and logs no Sales text", async () => {
    llm.unconfigured();

    await parse({ text: TEXT }).expect(200);

    expect(lines.find((l) => l.message === "llm.call")).toMatchObject({
      businessId: fx.alpha.businessId,
      data: { feature: "natural_language", outcome: "unconfigured" },
    });
    expect(lines.find((l) => l.message === "Sales parsed")).toMatchObject({
      businessId: fx.alpha.businessId,
      data: { parseMethod: "rule-based", itemCount: 2, unmatchedCount: 1, fallbackReason: "unconfigured" },
    });
    expect(JSON.stringify(lines)).not.toContain("halloumi");
  });

  it("matches only the session's Business's Products", async () => {
    llm.unconfigured();
    const res = await parse({ text: "8 halloumi" }, fx.alpha.cookie).expect(200);
    expect(res.body.parsed).toEqual([
      { rawText: "8 halloumi", product: "Halloumi", productId: null, quantity: 8, unit: null, matched: false },
    ]);

    llm.unconfigured();
    const beta = await parse({ text: "8 halloumi" }, fx.beta.cookie).expect(200);
    expect(beta.body.parsed[0]).toMatchObject({ product: "Halloumi", matched: true, unit: "pieces" });
  });

  it.each([
    ["no text", {}],
    ["empty text", { text: "" }],
    ["text over 1000 characters", { text: "x".repeat(1001) }],
  ])("refuses %s with 400 and doesn't call Claude", async (_case, body) => {
    const res = await parse(body).expect(400);
    expect(res.body).toMatchObject({ code: "VALIDATION_ERROR" });
    expect(llm.calls).toHaveLength(0);
  });

  it("needs a session and a Business", async () => {
    await request(app.getHttpServer()).post("/sales/parse").send({ text: TEXT }).expect(401);
    await parse({ text: TEXT }, fx.newcomer.cookie).expect(403);
  });

  it("allows 30 parses an hour per Business (costly)", async () => {
    for (let i = 0; i < 30; i++) {
      llm.unconfigured();
      await parse({ text: TEXT }).expect(200);
    }

    const res = await parse({ text: TEXT }).expect(429);
    expect(res.body).toMatchObject({ code: "RATE_LIMITED" });
    expect(llm.calls).toHaveLength(30);

    llm.unconfigured();
    await parse({ text: TEXT }, fx.beta.cookie).expect(200);
  });
});

describe("Sales parsing with its kill switch off (e2e)", () => {
  const llm = new FakeLlmAdapter();
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp({ llm, llmOff: ["natural_language"] }));
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
  });

  afterAll(async () => {
    await app?.close();
  });

  it("uses the rule-based parser without calling Claude", async () => {
    const res = await request(app.getHttpServer())
      .post("/sales/parse")
      .set("Cookie", fx.alpha.cookie)
      .send({ text: TEXT })
      .expect(200);

    expect(res.body).toEqual(ruleBased(fx.alpha.productId));
    expect(llm.calls).toEqual([]);
  });
});
