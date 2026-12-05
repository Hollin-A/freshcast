import { createZodDto } from "nestjs-zod";
import { businessSchema, createBusinessBodySchema } from "@freshcast/shared";

export class CreateBusinessDto extends createZodDto(createBusinessBodySchema) {}

export class BusinessDto extends createZodDto(businessSchema) {}
