import { Module } from "@nestjs/common";
import { CalendarModule } from "../calendar/calendar.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { LlmModule } from "../llm/llm.module.js";
import { SalesParseService } from "./sales-parse.service.js";
import { SalesController } from "./sales.controller.js";
import { SalesService } from "./sales.service.js";

/** Sales entries: add, list, delete, export as CSV (#37), and parse Natural language (#38). ADR-023. */
@Module({
  imports: [DatabaseModule, CalendarModule, LlmModule],
  controllers: [SalesController],
  providers: [SalesService, SalesParseService],
})
export class SalesModule {}
