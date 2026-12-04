import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@freshcast/db";
import {
  normalizeUnit,
  type ProductInput,
  type ProductListItem,
  type ProductResponse,
  sanitizeText,
  type UpdateProductBody,
} from "@freshcast/shared";
import type { SessionBusiness } from "../auth/auth-context.js";
import { BusinessCalendar } from "../calendar/business-calendar.js";
import { ApiException } from "../common/api-exception.js";
import { InjectScopedPrisma, type ScopedPrismaClient } from "../database/scoped-prisma.js";
import { SalesHistory } from "../sales-history/sales-history.js";
import { productTrends, TREND_DAYS } from "./product-trends.js";

const PRODUCT_FIELDS = { id: true, name: true, defaultUnit: true, isActive: true } as const;

type ProductRow = { id: string; name: string; defaultUnit: string | null; isActive: boolean };

/**
 * The Business's Products. Queries go through the scoped client, so another
 * Business's Product IDs are simply not found (ADR-025).
 */
@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectScopedPrisma() private readonly db: ScopedPrismaClient,
    private readonly calendar: BusinessCalendar,
    private readonly salesHistory: SalesHistory
  ) {}

  /** By name, with each Product's sales over the last 7 days. */
  async list(business: SessionBusiness, { active }: { active: boolean }): Promise<ProductListItem[]> {
    const calendar = this.calendar.forBusiness(business);
    const [products, current, previous] = await Promise.all([
      this.db.product.findMany({
        where: active ? { isActive: true } : {},
        select: PRODUCT_FIELDS,
        orderBy: { name: "asc" },
      }),
      this.salesHistory.read(calendar.trailing(TREND_DAYS)),
      this.salesHistory.read(calendar.trailing(TREND_DAYS, { weeksBack: 1 })),
    ]);

    const trends = productTrends(current, previous);
    return products.map((product) => ({ ...toResponse(product), ...trends.get(product.id) }));
  }

  async create(business: SessionBusiness, input: ProductInput): Promise<ProductResponse> {
    const name = sanitizeText(input.name);
    const product = await this.db.product
      .create({
        // Prisma's types require businessId; the scoped client checks it.
        data: { businessId: business.id, name, defaultUnit: normalizeUnit(input.defaultUnit) },
        select: PRODUCT_FIELDS,
      })
      .catch(rethrowNameTaken);

    this.logger.log({ data: { productId: product.id } }, "Product created");
    return toResponse(product);
  }

  /** Changes only the fields sent. An empty `defaultUnit` clears the unit. */
  async update(id: string, input: UpdateProductBody): Promise<ProductResponse> {
    const product = await this.db.product
      .update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: sanitizeText(input.name) }),
          ...(input.defaultUnit !== undefined && { defaultUnit: normalizeUnit(input.defaultUnit) }),
          ...(input.isActive !== undefined && { isActive: input.isActive }),
        },
        select: PRODUCT_FIELDS,
      })
      .catch((error: unknown) => {
        // P2025: no Product with this ID in the Business, including another Business's.
        if (isPrismaError(error, "P2025")) throw new ApiException("NOT_FOUND", "Product not found", 404);
        return rethrowNameTaken(error);
      });

    return toResponse(product);
  }
}

/** Omits an unset unit, as ADR-023 asks of optional fields. */
function toResponse({ defaultUnit, ...product }: ProductRow): ProductResponse {
  return { ...product, ...(defaultUnit !== null && { defaultUnit }) };
}

/** A Product name is unique per Business (`@@unique([businessId, name])`). */
function rethrowNameTaken(error: unknown): never {
  if (isPrismaError(error, "P2002")) {
    throw new ApiException("CONFLICT", "A Product with this name already exists", 409);
  }
  throw error;
}

function isPrismaError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}
