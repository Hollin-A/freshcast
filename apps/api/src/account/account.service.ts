import { Injectable, Logger } from "@nestjs/common";
import { ApiException } from "../common/api-exception.js";
import { PrismaService } from "../database/prisma.service.js";

/**
 * Deletes the Vendor's account: the User, their Auth.js accounts and
 * sessions, and their Business with everything it owns. Unscoped
 * (docs/ARCHITECTURE.md §4), because the auth tables aren't on the scoped
 * client. It takes the Vendor's ID from the session only.
 */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(private readonly prisma: PrismaService) {}

  async delete(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
    // Deleted by a concurrent request after the session guard ran.
    if (!user) return;
    if (user.isDemo) throw new ApiException("DEMO_ACCOUNT_PROTECTED", "The demo account can't be deleted.", 422);

    // Deleting the User cascades to Account, Session and the Business, and
    // from the Business to its Products, Sales entries, Sales items and
    // insights. Sales items and forecasts also reference Products with
    // ON DELETE RESTRICT, so they go first.
    await this.prisma.$transaction([
      this.prisma.salesItem.deleteMany({ where: { salesEntry: { business: { userId } } } }),
      this.prisma.demandForecast.deleteMany({ where: { business: { userId } } }),
      this.prisma.user.deleteMany({ where: { id: userId } }),
    ]);

    this.logger.log({ data: { userId } }, "Account deleted");
  }
}
