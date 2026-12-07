import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  createSalesSchema,
  listSalesQuerySchema,
  parseSalesResponseSchema,
  parseSalesSchema,
  salesEntryPageSchema,
  salesEntrySchema,
  salesWindowQuerySchema,
} from "@freshcast/shared";

export class CreateSalesDto extends createZodDto(createSalesSchema) {}
export class ListSalesQueryDto extends createZodDto(listSalesQuerySchema) {}
export class SalesWindowQueryDto extends createZodDto(salesWindowQuerySchema) {}
export class ParseSalesDto extends createZodDto(parseSalesSchema) {}
export class SalesEntryIdParamDto extends createZodDto(z.object({ id: z.string().min(1) })) {}

export class SalesEntryDto extends createZodDto(salesEntrySchema) {}
export class SalesEntryPageDto extends createZodDto(salesEntryPageSchema) {}
export class ParseSalesResponseDto extends createZodDto(parseSalesResponseSchema) {}
