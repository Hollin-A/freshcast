// Characterisation cases for Natural language sales parsing with Claude
// (ADR-023 §2, #38): the message sent to Claude, and how its reply becomes
// parsed lines. The Legacy API had no tests for this part.
//
// A Legacy suite (apps/web/src/services/__tests__/
// llm-sales-parser.characterisation.test.ts) runs them against the Legacy
// parser, so `expected` is what the Legacy API does today. The API runs the
// same cases through its mapping in a unit test and through POST
// /sales/parse in test/sales-parse.e2e-spec.ts.
//
// The rule-based fallback keeps its own unit tests, which moved with it.

export const PARSE_PRODUCTS = [
  { id: "p_eggs", name: "Eggs", defaultUnit: "pieces" },
  { id: "p_beef", name: "Minced beef", defaultUnit: "kg" },
  { id: "p_bread", name: "Bread", defaultUnit: "loaves" },
  { id: "p_lemon", name: "Lemon", defaultUnit: null },
];

/** The user message sent to Claude, with and without Products. */
export const USER_MESSAGE_CASES = [
  {
    name: "lists the Products, with their default units",
    text: "20 eggs and 2kg beef",
    products: PARSE_PRODUCTS,
    expected: 'Known products: Eggs (pieces), Minced beef (kg), Bread (loaves), Lemon\n\nSales input: "20 eggs and 2kg beef"',
  },
  {
    name: "says so when the Business has no Products",
    text: "20 eggs",
    products: [],
    expected: 'Known products: none yet\n\nSales input: "20 eggs"',
  },
];

/** Claude's JSON reply, and the parsed lines the Vendor gets back. */
export const REPLY_CASES = [
  {
    name: "matches Products by name or without a trailing s, and normalises units",
    reply: [
      { product: "eggs", quantity: 20, unit: null, matched: false, status: "ok" },
      { product: "Minced beef", quantity: 2, unit: "kgs", status: "ok" },
      { product: "Lemons", quantity: 3, unit: null, status: "ok" },
    ],
    expected: {
      parsed: [
        { rawText: "20 eggs", product: "Eggs", productId: "p_eggs", quantity: 20, unit: "pieces", matched: true, status: "ok" },
        { rawText: "2kgs Minced beef", product: "Minced beef", productId: "p_beef", quantity: 2, unit: "kg", matched: true, status: "ok" },
        { rawText: "3 Lemons", product: "Lemon", productId: "p_lemon", quantity: 3, unit: null, matched: true, status: "ok" },
      ],
      unmatched: [],
    },
  },
  {
    name: "keeps unknown Products, asks about vague quantities, and skips lines with no product",
    reply: [
      { product: "Halloumi", quantity: 8, unit: "pcs", status: "ok", clarification: "Not asked for" },
      { product: "Bread", quantity: null, unit: null, status: "ambiguous", clarification: "You said 'some' — how many exactly?" },
      { product: "", quantity: 1, unit: null, status: "ok" },
      { quantity: 2, unit: "kg", status: "ok" },
    ],
    expected: {
      parsed: [
        { rawText: "8pcs Halloumi", product: "Halloumi", productId: null, quantity: 8, unit: "pieces", matched: false, status: "ok" },
        {
          rawText: "? Bread",
          product: "Bread",
          productId: "p_bread",
          quantity: 0,
          unit: "loaves",
          matched: true,
          status: "ambiguous",
          clarification: "You said 'some' — how many exactly?",
        },
      ],
      unmatched: ["Halloumi"],
    },
  },
  {
    name: "treats a line without a status as ok",
    reply: [{ product: "Eggs", quantity: 5 }],
    expected: {
      parsed: [{ rawText: "5 Eggs", product: "Eggs", productId: "p_eggs", quantity: 5, unit: "pieces", matched: true, status: "ok" }],
      unmatched: [],
    },
  },
  {
    name: "returns no lines for an empty list",
    reply: [],
    expected: { parsed: [], unmatched: [] },
  },
];

/** Replies that aren't a list: the Legacy parser gives up and the rule-based parser runs. */
export const FALLBACK_REPLIES = [{ parsed: [] }, "20 eggs", null];
