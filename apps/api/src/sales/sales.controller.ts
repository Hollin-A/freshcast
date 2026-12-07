import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, StreamableFile } from "@nestjs/common";
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from "@nestjs/swagger";
import { ZodResponse } from "nestjs-zod";
import type { Page, ParseSalesResponse, SalesEntryResponse } from "@freshcast/shared";
import type { SessionBusiness } from "../auth/auth-context.js";
import { CurrentBusiness } from "../auth/current-session.decorator.js";
import { ApiProblemResponse } from "../openapi/problem.dto.js";
import { RateLimit } from "../rate-limit/rate-limits.js";
import {
  CreateSalesDto,
  ListSalesQueryDto,
  ParseSalesDto,
  ParseSalesResponseDto,
  SalesEntryDto,
  SalesEntryIdParamDto,
  SalesEntryPageDto,
  SalesWindowQueryDto,
} from "./sales.dto.js";
import { SalesParseService } from "./sales-parse.service.js";
import { SalesService } from "./sales.service.js";

@ApiTags("sales")
@Controller("sales")
export class SalesController {
  constructor(
    private readonly sales: SalesService,
    private readonly parser: SalesParseService
  ) {}

  @Get()
  @ApiOperation({
    summary: "The Business's Sales entries in a window of Business dates, newest first. Defaults to the last 30 days.",
  })
  @ZodResponse({ status: 200, type: SalesEntryPageDto })
  list(@CurrentBusiness() business: SessionBusiness, @Query() query: ListSalesQueryDto): Promise<Page<SalesEntryResponse>> {
    return this.sales.list(business, query);
  }

  @Post()
  @ApiOperation({ summary: "Save a Sales entry with its Sales items. HTML is stripped from `rawInput`." })
  @ZodResponse({ status: 201, type: SalesEntryDto })
  @ApiProblemResponse(400, "A Product ID isn't one of the Business's Products (`errors.items`)")
  @ApiProblemResponse(422, "The date is after the Business's today (DATE_IN_FUTURE)")
  create(@CurrentBusiness() business: SessionBusiness, @Body() body: CreateSalesDto): Promise<SalesEntryResponse> {
    return this.sales.create(business, body);
  }

  @Post("parse")
  @HttpCode(200)
  @RateLimit("costly")
  @ApiOperation({
    summary:
      "Suggest Sales items from the Vendor's Natural language text, matched to the Business's active Products. Claude parses it; if Claude fails, the rule-based parser does. Nothing is saved.",
  })
  @ZodResponse({ status: 200, type: ParseSalesResponseDto })
  @ApiProblemResponse(429, "More than 30 parses in an hour (RATE_LIMITED)")
  parse(@Body() { text }: ParseSalesDto): Promise<ParseSalesResponse> {
    return this.parser.parse(text);
  }

  @Get("export")
  @ApiOperation({
    summary:
      "Download the Sales items in a window of Business dates as CSV, oldest first. Defaults to the last 30 days. The Time column is in UTC.",
  })
  @ApiProduces("text/csv")
  @ApiOkResponse({ description: "A CSV file: Date,Time,Product,Quantity,Unit,Input Method", schema: { type: "string" } })
  async export(@CurrentBusiness() business: SessionBusiness, @Query() query: SalesWindowQueryDto): Promise<StreamableFile> {
    const { csv, filename } = await this.sales.exportCsv(business, query);
    return new StreamableFile(Buffer.from(csv), {
      type: "text/csv; charset=utf-8",
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Delete a Sales entry and its Sales items." })
  @ApiNoContentResponse({ description: "The Sales entry is deleted" })
  @ApiProblemResponse(404, "The Business has no Sales entry with this ID")
  delete(@Param() { id }: SalesEntryIdParamDto): Promise<void> {
    return this.sales.delete(id);
  }
}
