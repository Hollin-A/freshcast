import { Module } from "@nestjs/common";
import { CalendarModule } from "../calendar/calendar.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { SalesHistoryModule } from "../sales-history/sales-history.module.js";
import { ProductsController } from "./products.controller.js";
import { ProductsService } from "./products.service.js";

/** Products: list, add, rename, change unit, activate (#36, ADR-023). */
@Module({
  imports: [DatabaseModule, CalendarModule, SalesHistoryModule],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
