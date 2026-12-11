import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import { Forecaster } from "./forecasts.js";

/**
 * Forecast readiness and the Next-day and Week-ahead forecasts (#39,
 * ADR-006, ADR-015). Import it and inject `Forecaster`; pass the request's
 * `CalendarSnapshot`.
 */
@Module({
  imports: [DatabaseModule],
  providers: [Forecaster],
  exports: [Forecaster],
})
export class ForecastsModule {}
