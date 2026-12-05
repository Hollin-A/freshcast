import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { BusinessController } from "./business.controller.js";
import { BusinessService } from "./business.service.js";
import { OnboardingService } from "./onboarding.service.js";

/** The Vendor's Business: read it, or create it during onboarding (#36, ADR-023). */
@Module({
  imports: [DatabaseModule],
  controllers: [BusinessController],
  providers: [BusinessService, OnboardingService],
})
export class BusinessModule {}
