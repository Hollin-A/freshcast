import { z } from "zod";
import { normalizeUnit, type ParsedItem } from "@freshcast/shared";
import type { ParserProduct } from "./parser-product.js";

// Natural language parsing with Claude, moved from the Legacy API's
// services/llm-sales-parser.ts and prompts/parser.ts (#38). The prompt, the
// user message and the mapping are unchanged; test/sales-parse.cases.ts
// pins them, first checked against the Legacy parser.

/**
 * NL sales parser prompt, v2 (2026-04-24).
 * v1: Basic parsing with product matching
 * v2: Added ambiguous quantity detection and unit normalization
 */
export const PARSER_SYSTEM_PROMPT = `You are a sales data parser for a small retail business. Given a natural language description of sales and a list of known products, extract each item sold.

Return a JSON array where each item has:
- "product": the product name (use the known product name if it matches, otherwise use the name from the input)
- "quantity": the numeric quantity sold
- "unit": the unit of measurement (use exactly these values: kg, g, lbs, liters, ml, pieces, dozen, bottles, packs, bunches, loaves, cans, boxes, bags, trays, cartons, units — or null if no unit specified)
- "matched": true if the product matches a known product, false if it's new
- "status": "ok" if the quantity is clear, "ambiguous" if the quantity is vague (e.g., "some", "few", "a lot")
- "clarification": if status is "ambiguous", a short message asking the user to clarify (e.g., "You said 'few' — how many exactly?")

Rules:
- Match products case-insensitively against the known product list
- If a product name is close but not exact (e.g., "beef" vs "Minced beef"), match to the closest known product
- Extract quantities from natural language (e.g., "a dozen" = 12, "half kg" = 0.5)
- If no unit is specified, return null for unit
- Always return valid JSON`;

export const PARSER_MAX_TOKENS = 512;

/** The Business's Products, then the Vendor's text. */
export function parserUserMessage(text: string, products: ParserProduct[]): string {
  const productList = products.map((p) => `${p.name}${p.defaultUnit ? ` (${p.defaultUnit})` : ""}`).join(", ");
  return `Known products: ${productList || "none yet"}

Sales input: "${text}"`;
}

/**
 * Claude's reply: a list of lines. No stricter than the Legacy parser's
 * type cast (ADR-023 §2): every field may be missing, and the mapping skips
 * a line without a product. A reply that isn't a list is `invalid_output`,
 * where the Legacy parser also fell back. Other `status` values count as
 * "ok" (the Legacy parser passed them through to the App).
 */
export const parserReplySchema = z.array(
  z.object({
    product: z.string().nullish(),
    quantity: z.number().nullish(),
    unit: z.string().nullish(),
    status: z.string().nullish(),
    clarification: z.string().nullish(),
  })
);

export type ParserReply = z.output<typeof parserReplySchema>;

/**
 * Matches each line to a Product by name, or by the name without a
 * trailing "s", and fills the unit from the Product's default.
 */
export function toParsedItems(
  reply: ParserReply,
  products: ParserProduct[]
): { parsed: ParsedItem[]; unmatched: string[] } {
  const productMap = new Map(products.map((p) => [p.name.toLowerCase(), p]));
  const parsed: ParsedItem[] = [];

  for (const item of reply) {
    if (!item.product) continue;

    const key = item.product.toLowerCase();
    const product = productMap.get(key) ?? productMap.get(key.replace(/s$/, ""));
    const ambiguous = item.status === "ambiguous";

    parsed.push({
      rawText: `${item.quantity ?? "?"}${item.unit ? item.unit : ""} ${item.product}`,
      product: product?.name ?? item.product,
      productId: product?.id ?? null,
      quantity: item.quantity ?? 0,
      unit: normalizeUnit(item.unit ?? product?.defaultUnit ?? null),
      matched: product !== undefined,
      status: ambiguous ? "ambiguous" : "ok",
      ...(ambiguous && item.clarification ? { clarification: item.clarification } : {}),
    });
  }

  return { parsed, unmatched: parsed.filter((p) => !p.matched).map((p) => p.product) };
}
