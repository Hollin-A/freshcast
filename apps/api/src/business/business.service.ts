import { Injectable } from "@nestjs/common";
import type { BusinessResponse } from "@freshcast/shared";
import { InjectScopedPrisma, type ScopedPrismaClient } from "../database/scoped-prisma.js";
import { BUSINESS_FIELDS } from "./business-fields.js";

/** The session's Business, read through the scoped client (ADR-025). */
@Injectable()
export class BusinessService {
  constructor(@InjectScopedPrisma() private readonly db: ScopedPrismaClient) {}

  /** The scoped client matches the Business by its `id`. */
  get(): Promise<BusinessResponse> {
    return this.db.business.findFirstOrThrow({ select: BUSINESS_FIELDS });
  }
}
