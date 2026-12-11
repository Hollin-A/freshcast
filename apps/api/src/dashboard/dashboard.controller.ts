import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ZodResponse } from "nestjs-zod";
import type { Dashboard } from "@freshcast/shared";
import type { SessionBusiness } from "../auth/auth-context.js";
import { CurrentBusiness } from "../auth/current-session.decorator.js";
import { ApiProblemResponse } from "../openapi/problem.dto.js";
import { RateLimit } from "../rate-limit/rate-limits.js";
import { DashboardDto } from "./dashboard.dto.js";
import { DashboardService } from "./dashboard.service.js";

@ApiTags("dashboard")
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  // Costly: the first read of the Business's day calls Claude for Insights.
  @Get()
  @RateLimit("costly")
  @ApiOperation({
    summary:
      "The Home screen: today's and this week's sales, top Products, the Next-day and Week-ahead forecasts, and today's Insights (generated on the day's first read).",
  })
  @ZodResponse({ status: 200, type: DashboardDto })
  @ApiProblemResponse(429, "More than 30 reads in an hour (RATE_LIMITED)")
  read(@CurrentBusiness() business: SessionBusiness): Promise<Dashboard> {
    return this.dashboard.read(business);
  }
}
