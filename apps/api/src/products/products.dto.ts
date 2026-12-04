import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  listProductsQuerySchema,
  productInputSchema,
  productListItemSchema,
  productSchema,
  updateProductBodySchema,
} from "@freshcast/shared";

export class CreateProductDto extends createZodDto(productInputSchema) {}
export class UpdateProductDto extends createZodDto(updateProductBodySchema) {}
export class ListProductsQueryDto extends createZodDto(listProductsQuerySchema) {}
export class ProductIdParamDto extends createZodDto(z.object({ id: z.string().min(1) })) {}

export class ProductDto extends createZodDto(productSchema) {}
export class ProductListItemDto extends createZodDto(productListItemSchema) {}
