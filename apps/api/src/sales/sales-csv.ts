import { BusinessDate, type DateWindow } from "../calendar/business-date.js";

/** A Sales entry as the CSV export reads it. */
export interface CsvEntry {
  date: Date;
  createdAt: Date;
  inputMethod: "NATURAL_LANGUAGE" | "MANUAL";
  items: { quantity: number; unit: string | null; product: { name: string } }[];
}

const HEADER = "Date,Time,Product,Quantity,Unit,Input Method";

// The Legacy API formats the time in the server's time zone, UTC on Lambda.
// Showing the Business's time zone instead is #144.
const TIME = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/**
 * One row per Sales item, in the order given, exactly as the Legacy export
 * wrote it (characterisation cases in test/sales-export.cases.ts). Only
 * Product names with a comma are quoted, and the rows end without a newline.
 */
export function salesCsv(entries: readonly CsvEntry[]): string {
  const rows = [HEADER];
  for (const entry of entries) {
    const date = BusinessDate.fromDbDate(entry.date);
    const time = TIME.format(entry.createdAt);
    const method = entry.inputMethod === "NATURAL_LANGUAGE" ? "NL" : "Manual";
    for (const { quantity, unit, product } of entry.items) {
      const name = product.name.includes(",") ? `"${product.name}"` : product.name;
      rows.push(`${date},${time},${name},${quantity},${unit || ""},${method}`);
    }
  }
  return rows.join("\n");
}

export function salesCsvFilename({ from, to }: DateWindow): string {
  return `freshcast-sales-${from}-to-${to}.csv`;
}
