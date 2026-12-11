import { createZodDto } from "nestjs-zod";
import { dashboardSchema } from "@freshcast/shared";

export class DashboardDto extends createZodDto(dashboardSchema) {}
