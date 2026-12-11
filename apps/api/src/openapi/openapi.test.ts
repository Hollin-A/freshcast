import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { TerminusModule } from "@nestjs/terminus";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PROBLEM_CODES } from "@freshcast/shared";
import { HTTP_PIPELINE } from "../common/http-pipeline.js";
import { DashboardController } from "../dashboard/dashboard.controller.js";
import { DashboardService } from "../dashboard/dashboard.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { HealthController } from "../health/health.controller.js";
import { SalesController } from "../sales/sales.controller.js";
import { SalesParseService } from "../sales/sales-parse.service.js";
import { SalesService } from "../sales/sales.service.js";
import { setupOpenApi } from "./openapi.js";

// The served OpenAPI document, built from the real controllers' DTOs and
// decorators. Add each migrated controller here so its contract is checked.

type Spec = {
  openapi: string;
  security?: Record<string, string[]>[];
  paths: Record<
    string,
    Record<
      string,
      { responses: Record<string, Response>; parameters?: Parameter[]; security?: Record<string, string[]>[] }
    >
  >;
  components: {
    securitySchemes?: Record<string, { type: string; in?: string; name?: string }>;
    schemas: Record<string, { properties?: Record<string, { description?: string }> }>;
  };
};
type Parameter = { name: string; in: string; required?: boolean; schema: Record<string, unknown> };
type Response = { content?: Record<string, { schema: { $ref?: string } }> };

const ref = (response: Response, mediaType: string) => response.content?.[mediaType]?.schema.$ref;

describe("OpenAPI docs", () => {
  let app: INestApplication;
  let spec: Spec;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule.forRoot({ logger: false })],
      controllers: [HealthController, SalesController, DashboardController],
      providers: [
        ...HTTP_PIPELINE,
        { provide: PrismaService, useValue: {} },
        { provide: SalesService, useValue: {} },
        { provide: SalesParseService, useValue: {} },
        { provide: DashboardService, useValue: {} },
        { provide: ConfigService, useValue: { get: () => undefined } },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    setupOpenApi(app);
    await app.init();
    spec = (await request(app.getHttpServer()).get("/docs/json").expect(200)).body;
  });

  afterAll(() => app.close());

  it("serves Swagger UI at /docs", async () => {
    const res = await request(app.getHttpServer()).get("/docs").expect(200);
    expect(res.text).toContain("swagger-ui");
  });

  it("is OpenAPI 3.1", () => {
    expect(spec.openapi).toBe("3.1.0");
  });

  it("documents the health responses from their Zod schemas", () => {
    const live = spec.paths["/health/live"].get.responses;
    expect(ref(live["200"], "application/json")).toBe("#/components/schemas/HealthLiveDto_Output");

    const ready = spec.paths["/health/ready"].get.responses;
    expect(ref(ready["200"], "application/json")).toBe("#/components/schemas/HealthReadyDto_Output");
    expect(ref(ready["503"], "application/problem+json")).toBe(
      "#/components/schemas/HealthUnavailableDto"
    );
    expect(spec.components.schemas.HealthLiveDto_Output.properties).toHaveProperty("uptimeSeconds");
  });

  it("documents the Sales list's page and its query parameters", () => {
    const list = spec.paths["/sales"].get;
    expect(ref(list.responses["200"], "application/json")).toBe("#/components/schemas/SalesEntryPageDto_Output");
    const params = Object.fromEntries((list.parameters ?? []).map((p) => [p.name, p]));
    expect(Object.keys(params).sort()).toEqual(["from", "limit", "offset", "to"]);
    expect(params.limit).toMatchObject({ in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } });
    expect(params.from).toMatchObject({ in: "query", schema: { type: "string", format: "date" } });
  });

  it("documents the Sales CSV export as text/csv", () => {
    expect(spec.paths["/sales/export"].get.responses["200"].content).toHaveProperty("text/csv");
    expect(spec.paths["/sales/{id}"].delete.responses).toHaveProperty("204");
  });

  it("documents Sales parsing as a 200 action with its rate limit", () => {
    const parse = spec.paths["/sales/parse"].post;
    expect(ref(parse.responses["200"], "application/json")).toBe("#/components/schemas/ParseSalesResponseDto_Output");
    expect(parse.responses).toHaveProperty("429");
    expect(spec.components.schemas.ParseSalesResponseDto_Output.properties).toHaveProperty("parseMethod");
  });

  it("documents the dashboard with its rate limit and optional forecasts", () => {
    const dashboard = spec.paths["/dashboard"].get;
    expect(ref(dashboard.responses["200"], "application/json")).toBe("#/components/schemas/DashboardDto_Output");
    expect(dashboard.responses).toHaveProperty("429");
    const schema = spec.components.schemas.DashboardDto_Output as { required?: string[] };
    expect(schema.required).toEqual(expect.arrayContaining(["today", "week", "insights"]));
    expect(schema.required).not.toContain("nextDayForecast");
  });

  it("documents a Problem Details 500 on every route", () => {
    for (const methods of Object.values(spec.paths)) {
      for (const { responses } of Object.values(methods)) {
        expect(ref(responses["500"], "application/problem+json")).toBe(
          "#/components/schemas/ProblemDetailsDto"
        );
      }
    }
  });

  it("lists every problem code", () => {
    const code = spec.components.schemas.ProblemDetailsDto.properties?.code;
    for (const name of Object.keys(PROBLEM_CODES)) expect(code?.description).toContain(name);
  });

  it("requires the session cookie by default", () => {
    expect(spec.components.securitySchemes?.session).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "__Secure-authjs.session-token",
    });
    expect(spec.security).toEqual([{ session: [] }]);
  });

  it("marks @Public() routes as needing no session", () => {
    expect(spec.paths["/health/live"].get.security).toEqual([{}]);
    expect(spec.paths["/health/ready"].get.security).toEqual([{}]);
  });
});
