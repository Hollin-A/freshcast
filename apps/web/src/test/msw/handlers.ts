import { http, HttpResponse } from "msw";
import type * as z from "zod";
import {
  chatSchema,
  createBusinessBodySchema,
  createSalesSchema,
  listSalesQuerySchema,
  parseSalesSchema,
  productInputSchema,
  productSchema,
  updateProductBodySchema,
  type BusinessResponse,
  type Page,
  type ParseSalesResponse,
  type ParsedItem,
} from "@freshcast/shared";
import type { ProductRecord } from "@/hooks/use-products";
import type { SalesEntry } from "@/hooks/use-sales";
import { fail, ok } from "./envelope";
import { invalidBody, problem } from "./problem";
import { onboarded } from "./fixtures/onboarded";
import { session } from "./fixtures/session";
import { FIXTURE_TODAY, type Scenario } from "./fixtures/types";

// One handler per /api endpoint the App calls, in the Legacy envelope or,
// for domains switched to the API, as plain resources and Problem Details.
// Request bodies are checked against the shared schemas, so a component
// sending a malformed body gets the same 400 as from the real route. Handlers don't keep state:
// a mutation returns its result, but later reads still return the fixture.
// Override a single endpoint in a test with server.use(...).

async function parseBody<S extends z.ZodType>(request: Request, schema: S) {
  return schema.safeParse(await request.json().catch(() => null));
}

const invalid = (error: z.ZodError) =>
  fail(400, "VALIDATION_ERROR", "Invalid input", { issues: error.issues });

// The Product as POST and PATCH return it: the shared schema drops the
// list's 7-day figures.
function toRecord(p: Scenario["products"][number]): ProductRecord {
  return productSchema.parse(p);
}

export function createHandlers(scenario: Scenario = onboarded) {
  const { business, products, sales, dashboard, dayForecast } = scenario;
  const findProduct = (id: string) => products.find((p) => p.id === id);

  return [
    // Auth. Auth.js answers the session endpoint without the envelope.
    http.get("/api/auth/session", () => HttpResponse.json(session)),
    http.post("/api/auth/signup", () =>
      ok({ message: "Account created successfully" }, { status: 201 }),
    ),
    http.post("/api/auth/forgot-password", () =>
      ok({ message: "If an account exists, a reset link has been sent." }),
    ),
    http.post("/api/auth/reset-password", () =>
      ok({ message: "Password reset successfully. You can now log in." }),
    ),
    http.post("/api/auth/send-verification", () =>
      ok({ message: "Verification email sent" }),
    ),

    // Account and business
    // Account delete: served by the API's DELETE /me (#36).
    http.delete("/api/account", () => new HttpResponse(null, { status: 204 })),
    // Onboarding: served by the API's POST /me/business (#36).
    http.post("/api/business", async ({ request }) => {
      const body = await parseBody(request, createBusinessBodySchema);
      if (!body.success) return invalidBody(body.error);
      const { name, type, locale, timezone } = body.data;
      return HttpResponse.json(
        { id: business.id, name, type, locale, timezone, region: "AU-VIC" } satisfies BusinessResponse,
        { status: 201 },
      );
    }),
    http.post("/api/demo", () =>
      dashboard.totalEntries > 0
        ? fail(409, "CONFLICT", "Demo data can only be loaded on an empty account")
        : ok({ message: "Demo data loaded. Your dashboard is ready." }, { status: 201 }),
    ),

    // Dashboard: served by the API's GET /dashboard (#39).
    http.get("/api/dashboard", () => HttpResponse.json(dashboard)),
    // Predictions: Legacy, with no App caller (#39 deletes it).
    http.get("/api/predictions", () =>
      dayForecast
        ? ok(dayForecast)
        : fail(422, "INSUFFICIENT_DATA", "Log at least 5 days of sales to see predictions"),
    ),

    // Products: served by the API (#36), so plain resources and Problem
    // Details. Like the API, a name differing only in case is a conflict.
    http.get("/api/products", ({ request }) => {
      const active = new URL(request.url).searchParams.get("active") !== "false";
      return HttpResponse.json(active ? products.filter((p) => p.isActive) : products);
    }),
    http.post("/api/products", async ({ request }) => {
      const body = await parseBody(request, productInputSchema);
      if (!body.success) return invalidBody(body.error);
      if (products.some((p) => p.name.toLowerCase() === body.data.name.toLowerCase())) {
        return problem(409, "CONFLICT", "A Product with this name already exists");
      }
      const created: ProductRecord = { id: "prod_new", name: body.data.name, isActive: true };
      if (body.data.defaultUnit) created.defaultUnit = body.data.defaultUnit;
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch("/api/products/:id", async ({ request, params }) => {
      const body = await parseBody(request, updateProductBodySchema);
      if (!body.success) return invalidBody(body.error);
      const product = findProduct(String(params.id));
      if (!product) return problem(404, "NOT_FOUND", "Product not found");
      return HttpResponse.json<ProductRecord>({ ...toRecord(product), ...body.data });
    }),

    // Sales: list, save and delete are served by the API's /sales (#37).
    http.get("/api/sales", ({ request }) => {
      const query = listSalesQuerySchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!query.success) return invalidBody(query.error);
      const { from, to, limit, offset } = query.data;
      const matching = sales.filter(
        (e) => (!from || e.date >= from) && (!to || e.date <= to),
      );
      return HttpResponse.json<Page<SalesEntry>>({
        items: matching.slice(offset, offset + limit),
        meta: { total: matching.length, limit, offset },
      });
    }),
    http.post("/api/sales", async ({ request }) => {
      const body = await parseBody(request, createSalesSchema);
      if (!body.success) return invalidBody(body.error);
      const { date, inputMethod, rawInput, items } = body.data;
      if (date > FIXTURE_TODAY) {
        return problem(422, "DATE_IN_FUTURE", "The date can't be after today.");
      }
      if (items.some((i) => !findProduct(i.productId))) {
        return problem(404, "NOT_FOUND", "Product not found");
      }
      const entry: SalesEntry = {
        id: "entry_new",
        date,
        inputMethod,
        ...(rawInput && { rawInput }),
        createdAt: `${date}T12:00:00.000Z`,
        items: items.map((i, n) => ({
          id: `item_new_${n}`,
          quantity: i.quantity,
          ...(i.unit && { unit: i.unit }),
          product: { id: i.productId, name: findProduct(i.productId)!.name },
        })),
      };
      return HttpResponse.json(entry, { status: 201 });
    }),
    http.delete("/api/sales/:id", ({ params }) =>
      sales.some((e) => e.id === params.id)
        ? new HttpResponse(null, { status: 204 })
        : problem(404, "NOT_FOUND", "Sales entry not found"),
    ),
    // Matches each product named in the text; the API's tests cover the
    // real parsers.
    http.post("/api/sales/parse", async ({ request }) => {
      const body = await parseBody(request, parseSalesSchema);
      if (!body.success) return invalidBody(body.error);
      const text = body.data.text.toLowerCase();
      const parsed: ParsedItem[] = products
        .filter((p) => text.includes(p.name.toLowerCase()))
        .map((p) => ({
          rawText: p.name,
          product: p.name,
          productId: p.id,
          quantity: 1,
          unit: p.defaultUnit ?? null,
          matched: true,
          status: "ok",
        }));
      return HttpResponse.json<ParseSalesResponse>({ parsed, unmatched: [], parseMethod: "rule-based" });
    }),

    // Chat
    http.post("/api/chat", async ({ request }) => {
      const body = await parseBody(request, chatSchema);
      if (!body.success) return invalid(body.error);
      return ok({ response: `${products[0]?.name ?? "Your top product"} is selling best this week.` });
    }),
  ];
}
