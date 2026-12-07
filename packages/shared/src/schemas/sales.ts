import * as z from "zod";
import { pageSchema } from "./problem.js";

const INPUT_METHODS = ["NATURAL_LANGUAGE", "MANUAL"] as const;

const salesItemInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().optional().nullable(),
});

const salesItemsSchema = z.array(salesItemInputSchema).min(1).max(50);

// POST /sales. A `date` after the Business's today is refused with
// 422 DATE_IN_FUTURE.
export const createSalesSchema = z.object({
  date: z.iso.date(),
  inputMethod: z.enum(INPUT_METHODS),
  rawInput: z.string().max(1000).optional().nullable(),
  items: salesItemsSchema,
});

// POST /api/sales/parse (Legacy) and POST /sales/parse
export const parseSalesSchema = z.object({
  text: z.string().min(1).max(1000),
});

// One parsed line from the sales parsers, shown on the
// confirmation screen before saving.
export const parsedItemSchema = z.object({
  rawText: z.string().describe("The part of the Vendor's text this line came from."),
  product: z.string().describe("The matched Product's name, or the name as the Vendor wrote it."),
  productId: z.string().nullable().describe("The matched Product, or null when no Product matched."),
  quantity: z.number(),
  unit: z.string().nullable(),
  matched: z.boolean(),
  status: z.enum(["ok", "ambiguous"]).optional().describe("Only from Claude. `ambiguous` when the quantity was vague."),
  clarification: z.string().optional().describe("Only with `ambiguous`: a question for the Vendor."),
});

export type ParsedItem = z.infer<typeof parsedItemSchema>;

export const PARSE_METHODS = ["llm", "rule-based"] as const;

// The API's contract (ADR-023)

// GET /sales and GET /sales/export: a window of Business dates, both ends
// included. The Legacy defaults stay: the 30 days before today, to today.
export const salesWindowQuerySchema = z.object({
  from: z.iso.date().optional().describe("First Business date. Defaults to 30 days before today."),
  to: z.iso.date().optional().describe("Last Business date. Defaults to today."),
});

// GET /sales: newest first, 20 to a page by default.
export const listSalesQuerySchema = salesWindowQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const salesItemSchema = z.object({
  id: z.string(),
  quantity: z.number(),
  unit: z.string().optional().describe("Omitted when the Sales item has none."),
  product: z.object({ id: z.string(), name: z.string() }),
});

// A Sales entry as GET and POST /sales return it.
export const salesEntrySchema = z.object({
  id: z.string(),
  date: z.iso.date().describe("The Business date of the sales."),
  inputMethod: z.enum(INPUT_METHODS),
  rawInput: z.string().optional().describe("The Vendor's text, for Natural language entries."),
  createdAt: z.iso.datetime().describe("When the Sales entry was saved, in UTC."),
  items: z.array(salesItemSchema),
});

export const salesEntryPageSchema = pageSchema(salesEntrySchema);

// POST /sales/parse: suggested Sales items. Nothing is saved.
export const parseSalesResponseSchema = z.object({
  parsed: z.array(parsedItemSchema),
  unmatched: z.array(z.string()).describe("The names of the parsed lines that matched no Product."),
  parseMethod: z.enum(PARSE_METHODS).describe("`llm` when Claude parsed the text, `rule-based` when the fallback did."),
});

export type CreateSalesBody = z.infer<typeof createSalesSchema>;
export type SalesWindowQuery = z.infer<typeof salesWindowQuerySchema>;
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
export type SalesEntryResponse = z.infer<typeof salesEntrySchema>;
export type ParseSalesBody = z.infer<typeof parseSalesSchema>;
export type ParseSalesResponse = z.infer<typeof parseSalesResponseSchema>;
