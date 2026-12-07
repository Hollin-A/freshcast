import { describe, expect, it } from "vitest";
import { FALLBACK_REPLIES, PARSE_PRODUCTS, REPLY_CASES, USER_MESSAGE_CASES } from "../../test/sales-parse.cases.js";
import { parserReplySchema, parserUserMessage, toParsedItems } from "./llm-sales-parser.js";

// The shared characterisation cases, without Claude or the database: the
// e2e suite checks the route sends the message and maps the reply.
describe("parserUserMessage", () => {
  it.each(USER_MESSAGE_CASES)("$name", ({ text, products, expected }) => {
    expect(parserUserMessage(text, products)).toBe(expected);
  });
});

describe("toParsedItems", () => {
  it.each(REPLY_CASES)("$name", ({ reply, expected }) => {
    expect(toParsedItems(parserReplySchema.parse(reply), PARSE_PRODUCTS)).toEqual(expected);
  });

  it("counts a status other than ambiguous as ok", () => {
    const reply = parserReplySchema.parse([{ product: "Eggs", quantity: 2, status: "unsure", clarification: "?" }]);
    expect(toParsedItems(reply, PARSE_PRODUCTS).parsed).toEqual([
      { rawText: "2 Eggs", product: "Eggs", productId: "p_eggs", quantity: 2, unit: "pieces", matched: true, status: "ok" },
    ]);
  });
});

describe("parserReplySchema", () => {
  it.each(FALLBACK_REPLIES)("refuses a reply that isn't a list: %j", (reply) => {
    expect(parserReplySchema.safeParse(reply).success).toBe(false);
  });
});
