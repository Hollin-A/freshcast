import { describe, expect, it } from "vitest";
import { EXPORT_CASES, normaliseSpaces } from "../../test/sales-export.cases.js";
import { type CsvEntry, salesCsv, salesCsvFilename } from "./sales-csv.js";
import { BusinessDate } from "../calendar/business-date.js";

// The shared characterisation cases, without the database: the e2e suite
// checks the query (window and order), this checks the formatting.
const { from, to } = EXPORT_CASES.query;
const entries: CsvEntry[] = EXPORT_CASES.entries
  .filter(({ date }) => date >= from && date <= to)
  .map((entry) => ({
    date: BusinessDate.toDbDate(BusinessDate.parse(entry.date)),
    createdAt: new Date(entry.createdAt),
    inputMethod: entry.inputMethod,
    items: entry.items.map(({ product, quantity, unit }) => ({ quantity, unit, product: { name: product } })),
  }))
  .sort((a, b) => a.date.getTime() - b.date.getTime() || a.createdAt.getTime() - b.createdAt.getTime());

describe("salesCsv", () => {
  it("writes the Legacy export's rows", () => {
    expect(normaliseSpaces(salesCsv(entries))).toBe(EXPORT_CASES.expected.lines.join("\n"));
  });

  it("writes only the header when there are no Sales entries", () => {
    expect(salesCsv([])).toBe(EXPORT_CASES.expected.lines[0]);
  });

  it("names the file after the window", () => {
    const window = { from: BusinessDate.parse(from), to: BusinessDate.parse(to) };
    expect(`attachment; filename="${salesCsvFilename(window)}"`).toBe(EXPORT_CASES.expected.contentDisposition);
  });
});
