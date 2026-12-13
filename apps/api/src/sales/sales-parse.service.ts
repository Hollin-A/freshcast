import { Injectable, Logger } from "@nestjs/common";
import type { ParseSalesResponse } from "@freshcast/shared";
import { InjectScopedPrisma, type ScopedPrismaClient } from "../database/scoped-prisma.js";
import { LlmService } from "../llm/llm.service.js";
import {
  PARSER_MAX_TOKENS,
  PARSER_SYSTEM_PROMPT,
  parserReplySchema,
  parserUserMessage,
  toParsedItems,
} from "./llm-sales-parser.js";
import { parseSalesInput } from "./rule-based-parser.js";

/**
 * Turns a Vendor's Natural language text into suggested Sales items,
 * matched to the Business's active Products. Nothing is saved.
 *
 * Claude parses first. Any failure (`unconfigured`, `upstream`,
 * `invalid_output`, `refused`, or `disabled` by the kill switch) falls back
 * to the rule-based parser, so the Vendor always gets an answer.
 */
@Injectable()
export class SalesParseService {
  private readonly logger = new Logger(SalesParseService.name);

  constructor(
    @InjectScopedPrisma() private readonly db: ScopedPrismaClient,
    private readonly llm: LlmService
  ) {}

  async parse(text: string): Promise<ParseSalesResponse> {
    const products = await this.db.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true, defaultUnit: true },
    });

    const result = await this.llm.generate({
      feature: "natural_language",
      system: PARSER_SYSTEM_PROMPT,
      messages: [{ role: "user", content: parserUserMessage(text, products) }],
      schema: parserReplySchema,
      maxTokens: PARSER_MAX_TOKENS,
    });

    const response: ParseSalesResponse = result.ok
      ? { ...toParsedItems(result.value, products), parseMethod: "llm" }
      : { ...parseSalesInput(text, products), parseMethod: "rule-based" };

    // Counts only: the text is the Business's sales.
    const data = {
      parseMethod: response.parseMethod,
      itemCount: response.parsed.length,
      unmatchedCount: response.unmatched.length,
      ...(!result.ok && { fallbackReason: result.reason }),
    };
    this.logger.log({ data }, "Sales parsed");
    return response;
  }
}
