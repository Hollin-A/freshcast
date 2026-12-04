import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ZodResponse } from "nestjs-zod";
import type { ProductListItem, ProductResponse } from "@freshcast/shared";
import type { SessionBusiness } from "../auth/auth-context.js";
import { CurrentBusiness } from "../auth/current-session.decorator.js";
import { ApiProblemResponse } from "../openapi/problem.dto.js";
import {
  CreateProductDto,
  ListProductsQueryDto,
  ProductDto,
  ProductIdParamDto,
  ProductListItemDto,
  UpdateProductDto,
} from "./products.dto.js";
import { ProductsService } from "./products.service.js";

@ApiTags("products")
@Controller("products")
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: "The Business's Products by name, with their sales over the last 7 days." })
  @ZodResponse({ status: 200, type: [ProductListItemDto] })
  list(@CurrentBusiness() business: SessionBusiness, @Query() query: ListProductsQueryDto): Promise<ProductListItem[]> {
    return this.products.list(business, query);
  }

  @Post()
  @ApiOperation({ summary: "Add a Product. HTML is stripped from the name, and the unit is normalised." })
  @ZodResponse({ status: 201, type: ProductDto })
  @ApiProblemResponse(409, "The Business already has a Product with this name")
  create(@CurrentBusiness() business: SessionBusiness, @Body() body: CreateProductDto): Promise<ProductResponse> {
    return this.products.create(business, body);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Rename a Product, change its unit, or make it active or inactive." })
  @ZodResponse({ status: 200, type: ProductDto })
  @ApiProblemResponse(404, "The Business has no Product with this ID")
  @ApiProblemResponse(409, "The Business already has a Product with this name")
  update(@Param() { id }: ProductIdParamDto, @Body() body: UpdateProductDto): Promise<ProductResponse> {
    return this.products.update(id, body);
  }
}
