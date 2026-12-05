import { Body, Controller, Get, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ZodResponse } from "nestjs-zod";
import type { BusinessResponse } from "@freshcast/shared";
import { CurrentUser, type SessionUser } from "../auth/current-session.decorator.js";
import { ApiProblemResponse } from "../openapi/problem.dto.js";
import { BusinessDto, CreateBusinessDto } from "./business.dto.js";
import { BusinessService } from "./business.service.js";
import { OnboardingService } from "./onboarding.service.js";

@ApiTags("business")
@Controller("me/business")
export class BusinessController {
  constructor(
    private readonly business: BusinessService,
    private readonly onboarding: OnboardingService
  ) {}

  @Get()
  @ApiOperation({ summary: "The signed-in Vendor's Business." })
  @ZodResponse({ status: 200, type: BusinessDto })
  @ApiProblemResponse(403, "The Vendor hasn't finished onboarding (BUSINESS_REQUIRED)")
  // The scoped client answers 403 BUSINESS_REQUIRED before onboarding.
  get(): Promise<BusinessResponse> {
    return this.business.get();
  }

  @Post()
  @ApiOperation({
    summary: "Onboarding: create the Vendor's Business with its first Products. HTML is stripped from names, and units are normalised.",
  })
  @ZodResponse({ status: 201, type: BusinessDto })
  @ApiProblemResponse(409, "The Vendor already has a Business")
  create(@CurrentUser() user: SessionUser, @Body() body: CreateBusinessDto): Promise<BusinessResponse> {
    return this.onboarding.createBusiness(user.id, body);
  }
}
