import { Injectable, Logger } from "@nestjs/common";
import { LlmService } from "../llm/llm.service.js";
import type { GeneratedInsight } from "./insight.js";
import { templateInsights } from "./insight-templates.js";
import { INSIGHT_MAX_TOKENS, INSIGHT_SYSTEM_PROMPT, insightReplySchema, insightUserMessage, toInsights } from "./llm-insights.js";
import type { WeekFigures } from "./week-figures.js";

/**
 * Generates a week's Insights: Claude first, the templates for every
 * failure reason. Stores nothing.
 */
@Injectable()
export class InsightGenerator {
  private readonly logger = new Logger(InsightGenerator.name);

  constructor(private readonly llm: LlmService) {}

  async generate(week: WeekFigures): Promise<GeneratedInsight[]> {
    const result = await this.llm.generate({
      feature: "insights",
      system: INSIGHT_SYSTEM_PROMPT,
      messages: [{ role: "user", content: insightUserMessage(week) }],
      schema: insightReplySchema,
      maxTokens: INSIGHT_MAX_TOKENS,
    });

    const insights = result.ok ? toInsights(result.value) : templateInsights(week);

    // Counts only: the Insights describe the Business's sales.
    const data = {
      generationMethod: result.ok ? "llm" : "template",
      count: insights.length,
      ...(!result.ok && { fallbackReason: result.reason }),
    };
    this.logger.log({ data }, "Insights generated");
    return insights;
  }
}
