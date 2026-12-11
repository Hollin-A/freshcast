import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ClsModule } from "nestjs-cls";
import { AccountModule } from "./account/account.module.js";
import { BusinessModule } from "./business/business.module.js";
import { DashboardModule } from "./dashboard/dashboard.module.js";
import { HTTP_PIPELINE } from "./common/http-pipeline.js";
import { validateEnv } from "./config/env.schema.js";
import { DatabaseModule } from "./database/database.module.js";
import { GuardsModule } from "./guards/guards.module.js";
import { HealthModule } from "./health/health.module.js";
import { LoggingModule } from "./logging/logging.module.js";
import { ProductsModule } from "./products/products.module.js";
import { SalesModule } from "./sales/sales.module.js";
import { SecretsModule } from "./secrets/secrets.module.js";

@Module({
  imports: [
    // Reads apps/api/.env locally; in production the variables come from the
    // ECS task definition. Invalid values stop startup (see env.schema.ts).
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    LoggingModule,
    // A context per request (AsyncLocalStorage). SessionGuard puts the
    // session's Business in it for the scoped Prisma client.
    ClsModule.forRoot({ global: true, middleware: { mount: true } }),
    DatabaseModule,
    SecretsModule,
    // Session authentication, then rate limiting, on every route.
    GuardsModule,
    HealthModule,
    AccountModule,
    BusinessModule,
    ProductsModule,
    SalesModule,
    DashboardModule,
  ],
  providers: [...HTTP_PIPELINE],
})
export class AppModule {}
