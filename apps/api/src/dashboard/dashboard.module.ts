import { Module } from "@nestjs/common";
import { CalendarModule } from "../calendar/calendar.module.js";
import { ForecastsModule } from "../forecasts/forecasts.module.js";
import { InsightsModule } from "../insights/insights.module.js";
import { SalesHistoryModule } from "../sales-history/sales-history.module.js";
import { DashboardController } from "./dashboard.controller.js";
import { DashboardService } from "./dashboard.service.js";

/** GET /dashboard (#39, ADR-023). */
@Module({
  imports: [CalendarModule, SalesHistoryModule, ForecastsModule, InsightsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
