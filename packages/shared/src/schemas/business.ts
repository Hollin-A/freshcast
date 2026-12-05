import * as z from "zod";
import { BUSINESS_TYPES } from "../constants.js";
import { sanitizeText } from "../text.js";
import { productInputSchema } from "./products.js";

// POST /api/business
export const createBusinessSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(BUSINESS_TYPES),
  locale: z.string().min(2).max(10).default("en"),
  timezone: z.string().min(1).max(50).default("UTC"),
  products: z.array(productInputSchema).min(1).max(10),
});

// PATCH /api/business
export const updateBusinessSchema = z.object({
  weeklyEmailEnabled: z.boolean().optional(),
});

// The API's contract (ADR-023)

/** True for a timezone `Intl` knows, such as "Australia/Melbourne". */
function isTimezone(value: string): boolean {
  try {
    Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// POST /me/business: onboarding. The Legacy body, plus two checks in the
// schema: a known timezone (the Legacy route checked it after parsing) and
// Product names that differ once HTML is stripped (the Legacy route answered
// 500 for duplicates).
export const createBusinessBodySchema = createBusinessSchema.extend({
  timezone: z
    .string()
    .min(1)
    .max(50)
    .default("UTC")
    .refine(isTimezone, { error: "Unknown timezone" })
    .describe('An IANA timezone, such as "Australia/Melbourne".'),
  products: z
    .array(productInputSchema)
    .min(1)
    .max(10)
    .refine((products) => new Set(products.map((p) => sanitizeText(p.name))).size === products.length, {
      error: "Product names must be different",
    })
    .describe("The Business's first Products. HTML is stripped from names, and units are normalised."),
});

// The Business as GET and POST /me/business return it.
export const businessSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(BUSINESS_TYPES),
  locale: z.string(),
  timezone: z.string(),
  region: z.string().describe('Public-holiday region, such as "AU-VIC".'),
});

export type CreateBusinessBody = z.infer<typeof createBusinessBodySchema>;
export type BusinessResponse = z.infer<typeof businessSchema>;

// Onboarding step 1 form
export const businessDetailsFormSchema = z.object({
  name: z.string().min(1, { error: "Business name is required" }).max(100),
  type: z.enum(BUSINESS_TYPES, { error: "Please select a business type" }),
});
export type BusinessDetailsFormValues = z.infer<typeof businessDetailsFormSchema>;
