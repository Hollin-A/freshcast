import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { AccountController } from "./account.controller.js";
import { AccountService } from "./account.service.js";

/** The Vendor's account: delete it (#36, ADR-023). */
@Module({
  imports: [DatabaseModule],
  controllers: [AccountController],
  providers: [AccountService],
})
export class AccountModule {}
