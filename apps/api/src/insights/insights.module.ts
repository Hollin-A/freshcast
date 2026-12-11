import { Module } from "@nestjs/common";
import { CalendarModule } from "../calendar/calendar.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { LlmModule } from "../llm/llm.module.js";
import { SalesHistoryModule } from "../sales-history/sales-history.module.js";
import { InsightGenerator } from "./insight-generator.js";
import { Insights } from "./insights.js";

/** Today's Insights (#39): figures from Sales history, generation by Claude or the templates, stored per day. */
@Module({
  imports: [DatabaseModule, CalendarModule, SalesHistoryModule, LlmModule],
  providers: [InsightGenerator, Insights],
  exports: [Insights],
})
export class InsightsModule {}
