import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@freshcast/db";
import { type BusinessResponse, type CreateBusinessBody, normalizeUnit, sanitizeText } from "@freshcast/shared";
import { ApiException } from "../common/api-exception.js";
import { PrismaService } from "../database/prisma.service.js";
import { BUSINESS_FIELDS } from "./business-fields.js";

/**
 * Onboarding: creates the Vendor's Business with its first Products.
 * Unscoped (docs/ARCHITECTURE.md §4), because the Business it creates
 * doesn't exist yet. It takes the Vendor's ID from the session only, and
 * each Vendor has at most one Business (`Business.userId` is unique).
 */
@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createBusiness(userId: string, input: CreateBusinessBody): Promise<BusinessResponse> {
    const existing = await this.prisma.business.findUnique({ where: { userId }, select: { id: true } });
    if (existing) throw businessExists();

    const business = await this.prisma.business
      .create({
        data: {
          userId,
          name: sanitizeText(input.name),
          type: input.type,
          locale: input.locale,
          timezone: input.timezone,
          onboarded: true,
          products: {
            create: input.products.map((p) => ({
              name: sanitizeText(p.name),
              defaultUnit: normalizeUnit(p.defaultUnit),
            })),
          },
        },
        select: BUSINESS_FIELDS,
      })
      .catch((error: unknown) => {
        // P2002 on `userId`: a second onboarding request won the race.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw businessExists();
        throw error;
      });

    this.logger.log({ data: { businessId: business.id, productCount: input.products.length } }, "Business created");
    return business;
  }
}

function businessExists(): ApiException {
  return new ApiException("CONFLICT", "You already have a business.", 409);
}
