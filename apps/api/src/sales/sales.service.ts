import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@freshcast/db";
import {
  type CreateSalesBody,
  type ListSalesQuery,
  type Page,
  type SalesEntryResponse,
  type SalesWindowQuery,
  sanitizeText,
} from "@freshcast/shared";
import type { SessionBusiness } from "../auth/auth-context.js";
import { BusinessCalendar, type CalendarSnapshot } from "../calendar/business-calendar.js";
import { BusinessDate, type DateWindow } from "../calendar/business-date.js";
import { ApiException } from "../common/api-exception.js";
import { paginated } from "../common/pagination.js";
import { InjectScopedPrisma, type ScopedPrismaClient } from "../database/scoped-prisma.js";
import { salesCsv, salesCsvFilename } from "./sales-csv.js";

/** The Legacy API's window when `from` or `to` is left out: 30 days ago to today. */
const DEFAULT_WINDOW_DAYS = 31;

const ENTRY_FIELDS = {
  id: true,
  date: true,
  inputMethod: true,
  rawInput: true,
  createdAt: true,
  items: {
    orderBy: { id: "asc" },
    select: { id: true, quantity: true, unit: true, product: { select: { id: true, name: true } } },
  },
} as const satisfies Prisma.SalesEntrySelect;

type EntryRow = Prisma.SalesEntryGetPayload<{ select: typeof ENTRY_FIELDS }>;

/**
 * The Business's Sales entries: add, list, delete and export as CSV.
 * Queries go through the scoped client, so another Business's Sales entry
 * IDs are not found (ADR-025).
 */
@Injectable()
export class SalesService {
  private readonly logger = new Logger(SalesService.name);

  constructor(
    @InjectScopedPrisma() private readonly db: ScopedPrismaClient,
    private readonly calendar: BusinessCalendar
  ) {}

  /** Refuses a date after the Business's today (422 DATE_IN_FUTURE). */
  async create(business: SessionBusiness, input: CreateSalesBody): Promise<SalesEntryResponse> {
    const date = BusinessDate.parse(input.date);
    if (this.calendar.forBusiness(business).isFuture(date)) {
      throw new ApiException("DATE_IN_FUTURE", "The date can't be after today.", 422);
    }
    await this.db.$assertOwned(
      "product",
      input.items.map((item) => item.productId),
      "items"
    );

    const entry = await this.db.salesEntry.create({
      data: {
        // Prisma's types require businessId; the scoped client checks it.
        businessId: business.id,
        date: BusinessDate.toDbDate(date),
        inputMethod: input.inputMethod,
        rawInput: input.rawInput ? sanitizeText(input.rawInput) : null,
        items: {
          create: input.items.map(({ productId, quantity, unit }) => ({ productId, quantity, unit: unit ?? null })),
        },
      },
      select: ENTRY_FIELDS,
    });

    this.logger.log({ data: { entryId: entry.id, itemCount: entry.items.length } }, "Sales entry created");
    return toResponse(entry);
  }

  /** Newest date first, and the latest saved first within a date. */
  async list(business: SessionBusiness, query: ListSalesQuery): Promise<Page<SalesEntryResponse>> {
    const where = { date: dbWindow(this.window(this.calendar.forBusiness(business), query)) };
    const [entries, total] = await Promise.all([
      this.db.salesEntry.findMany({
        where,
        select: ENTRY_FIELDS,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: query.limit,
        skip: query.offset,
      }),
      this.db.salesEntry.count({ where }),
    ]);
    return paginated(entries.map(toResponse), { total, limit: query.limit, offset: query.offset });
  }

  /** Deletes the Sales entry and its Sales items. */
  async delete(id: string): Promise<void> {
    await this.db.salesEntry.delete({ where: { id }, select: { id: true } }).catch((error: unknown) => {
      // P2025: no Sales entry with this ID in the Business, including another Business's.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new ApiException("NOT_FOUND", "Sales entry not found", 404);
      }
      throw error;
    });
    this.logger.log({ data: { entryId: id } }, "Sales entry deleted");
  }

  /** The window's Sales items as CSV, oldest first, with its file name. */
  async exportCsv(business: SessionBusiness, query: SalesWindowQuery): Promise<{ csv: string; filename: string }> {
    const window = this.window(this.calendar.forBusiness(business), query);
    const entries = await this.db.salesEntry.findMany({
      where: { date: dbWindow(window) },
      select: {
        date: true,
        createdAt: true,
        inputMethod: true,
        items: { orderBy: { id: "asc" }, select: { quantity: true, unit: true, product: { select: { name: true } } } },
      },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });

    this.logger.log({ data: { entries: entries.length } }, "Sales CSV exported");
    return { csv: salesCsv(entries), filename: salesCsvFilename(window) };
  }

  /** The dates asked for, each end defaulting as the Legacy API did. */
  private window(calendar: CalendarSnapshot, query: SalesWindowQuery): DateWindow {
    const fallback = calendar.trailing(DEFAULT_WINDOW_DAYS);
    return {
      from: query.from ? BusinessDate.parse(query.from) : fallback.from,
      to: query.to ? BusinessDate.parse(query.to) : fallback.to,
    };
  }
}

/** Both ends included. A window that ends before it starts finds nothing. */
function dbWindow({ from, to }: DateWindow): { gte: Date; lte: Date } {
  return { gte: BusinessDate.toDbDate(from), lte: BusinessDate.toDbDate(to) };
}

/** Omits unset fields, as ADR-023 asks of optional fields. */
function toResponse(entry: EntryRow): SalesEntryResponse {
  return {
    id: entry.id,
    date: BusinessDate.fromDbDate(entry.date),
    inputMethod: entry.inputMethod,
    ...(entry.rawInput !== null && { rawInput: entry.rawInput }),
    createdAt: entry.createdAt.toISOString(),
    items: entry.items.map(({ unit, ...item }) => ({ ...item, ...(unit !== null && { unit }) })),
  };
}
