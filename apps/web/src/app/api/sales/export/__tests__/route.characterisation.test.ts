import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
// The API's e2e suite runs the same cases against GET /sales/export (ADR-023 §2).
import { EXPORT_CASES, normaliseSpaces } from "../../../../../../../api/test/sales-export.cases";

type Row = {
  date: Date;
  createdAt: Date;
  inputMethod: string;
  items: { quantity: number; unit: string | null; product: { name: string } }[];
};

// Sales entries stored as the Legacy API stores them: a @db.Date at UTC midnight.
const rows: Row[] = EXPORT_CASES.entries.map((entry) => ({
  date: new Date(`${entry.date}T00:00:00.000Z`),
  createdAt: new Date(entry.createdAt),
  inputMethod: entry.inputMethod,
  items: entry.items.map(({ product, quantity, unit }) => ({ quantity, unit, product: { name: product } })),
}));

// Answers the export's one query: a date window, oldest first.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    salesEntry: {
      findMany: async ({ where }: { where: { date: { gte: Date; lte: Date } } }) =>
        rows
          .filter(({ date }) => date >= where.date.gte && date <= where.date.lte)
          .sort((a, b) => a.date.getTime() - b.date.getTime() || a.createdAt.getTime() - b.createdAt.getTime()),
    },
  },
}));

// The real helpers load next-auth, which plain Node can't import.
vi.mock("@/lib/api-helpers", () => ({
  getBusinessId: async () => "business",
  errorResponse: (code: string, message: string, status: number) =>
    Response.json({ error: { code, message } }, { status }),
}));

const { GET } = await import("../route");

describe("GET /api/sales/export (characterisation)", () => {
  // The Legacy API formats the Time column in the server's time zone, UTC on Lambda.
  const tz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "UTC";
  });
  afterAll(() => {
    process.env.TZ = tz;
  });

  it("gives one CSV row per Sales item, oldest first", async () => {
    const { from, to } = EXPORT_CASES.query;
    const res = await GET(new NextRequest(`http://localhost/api/sales/export?from=${from}&to=${to}`), undefined);

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toMatch(/^text\/csv/);
    expect(res.headers.get("Content-Disposition")).toBe(EXPORT_CASES.expected.contentDisposition);
    expect(normaliseSpaces(await res.text())).toBe(EXPORT_CASES.expected.lines.join("\n"));
  });
});
