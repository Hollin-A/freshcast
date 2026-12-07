import { Module } from "@nestjs/common";
import { CalendarModule } from "../calendar/calendar.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { SalesController } from "./sales.controller.js";
import { SalesService } from "./sales.service.js";

/** Sales entries: add, list, delete, export as CSV (#37, ADR-023). */
@Module({
  imports: [DatabaseModule, CalendarModule],
  controllers: [SalesController],
  providers: [SalesService],
})
export class SalesModule {}
