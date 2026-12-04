import * as z from "zod";

// POST /api/products and the API's POST /products, and each product in
// POST /api/business
export const productInputSchema = z.object({
  name: z.string().min(1).max(100),
  defaultUnit: z.string().max(20).optional(),
});

// PATCH /api/products (Legacy API: the ID is in the body)
export const updateProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100).optional(),
  defaultUnit: z.string().max(20).optional(),
  isActive: z.boolean().optional(),
});

// The API's contract (ADR-023)

// PATCH /products/:id. An empty `defaultUnit` clears the unit.
export const updateProductBodySchema = updateProductSchema.omit({ id: true });

// GET /products?active=. Only active Products unless `active=false`.
export const listProductsQuerySchema = z.object({
  active: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true")
    .describe("`false` includes inactive Products."),
});

// A Product as POST and PATCH /products return it.
export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  defaultUnit: z.string().optional().describe("Omitted when the Product has none."),
  isActive: z.boolean(),
});

// A Product in GET /products, with its sales over the last 7 Business dates
// (today included). Both figures are omitted when it sold nothing in the
// last 14 days.
export const productListItemSchema = productSchema.extend({
  avgPerDay: z.number().optional().describe("Average quantity sold per day over the last 7 days."),
  trend: z
    .number()
    .optional()
    .describe("Percent change from the 7 days before (12.5 means +12.5%); 0 when nothing sold then."),
});

export type UpdateProductBody = z.infer<typeof updateProductBodySchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductResponse = z.infer<typeof productSchema>;
export type ProductListItem = z.infer<typeof productListItemSchema>;
