import { beforeEach, describe, expect, it, vi } from "vitest";
// The API runs the same cases against POST /sales/parse (ADR-023 §2).
import {
  FALLBACK_REPLIES,
  PARSE_PRODUCTS,
  REPLY_CASES,
  USER_MESSAGE_CASES,
} from "../../../../api/test/sales-parse.cases";

// Claude's reply for the next call, and the user message it was sent.
let reply: unknown;
let sent: string | undefined;

vi.mock("@/lib/claude", () => ({
  generateJSON: async (_system: string, userMessage: string) => {
    sent = userMessage;
    return reply;
  },
}));

const { llmParseSalesInput } = await import("../llm-sales-parser");

describe("llmParseSalesInput (Legacy characterisation)", () => {
  beforeEach(() => {
    reply = [];
    sent = undefined;
  });

  it.each(USER_MESSAGE_CASES)("$name", async ({ text, products, expected }) => {
    await llmParseSalesInput(text, products);
    expect(sent).toBe(expected);
  });

  it.each(REPLY_CASES)("$name", async ({ reply: value, expected }) => {
    reply = value;
    expect(await llmParseSalesInput("text", PARSE_PRODUCTS)).toEqual({ ...expected, parseMethod: "llm" });
  });

  it.each(FALLBACK_REPLIES)("gives up on a reply that isn't a list: %j", async (value) => {
    reply = value;
    expect(await llmParseSalesInput("text", PARSE_PRODUCTS)).toBeNull();
  });
});
