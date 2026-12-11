import { z } from "zod";
import type { GeneratedInsight } from "./insight.js";
import { sum, WEEKDAY_NAMES, type WeekFigures } from "./week-figures.js";

// Insights from Claude, moved from the Legacy API's prompts/insights.ts and
// services/insight-generator.ts `generateLLMInsights` (#39). The prompt, the
// user message and the mapping are unchanged; test/dashboard.cases.ts pins
// them, first checked against the Legacy API.

/**
 * Insight generation prompt — v2 (2026-04-24)
 * v1: Single content string per insight
 * v2: Split into headline + description for editorial UI
 */
export const INSIGHT_SYSTEM_PROMPT = `You are a business analytics assistant for a small retail business. Given sales data, generate 3-5 short, actionable insights. Each insight should have a punchy headline and a brief one-line description.

Return a JSON array where each item has:
- "type": one of "TREND", "COMPARISON", "TOP_PRODUCTS", or "SUMMARY"
- "headline": short punchy headline (e.g., "Eggs sales up 73%")
- "description": brief actionable follow-up (e.g., "Biggest jump week-over-week.")

Only use the data provided. Do not make assumptions about data you don't have. Be specific with numbers and percentages.`;

export const INSIGHT_MAX_TOKENS = 512;

/** The week's figures by Product name and weekday name, rounded to whole units. */
export function insightUserMessage(week: WeekFigures): string {
  const byName = (products: WeekFigures["thisWeek"]) =>
    Object.fromEntries(products.map((p) => [p.name, Math.round(p.quantity)]));
  const dataContext = JSON.stringify({
    thisWeek: byName(week.thisWeek),
    previousWeek: byName(week.previousWeek),
    thisWeekTotal: Math.round(sum(week.thisWeek)),
    previousWeekTotal: Math.round(sum(week.previousWeek)),
    weekdayTotals: Object.fromEntries(week.days.map((d) => [WEEKDAY_NAMES[d.weekday], Math.round(d.quantity)])),
  });
  return `Here is the sales data for this business:\n${dataContext}`;
}

/**
 * Claude's reply: a list of Insights. No stricter than the Legacy type cast
 * (ADR-023 §2): every field may be anything, and the mapping drops what it
 * can't use. A reply that isn't a list of objects is `invalid_output`.
 */
export const insightReplySchema = z.array(
  z.object({
    type: z.unknown().optional(),
    headline: z.unknown().optional(),
    content: z.unknown().optional(),
    description: z.unknown().optional(),
  })
);

export type InsightReply = z.output<typeof insightReplySchema>;

const INSIGHT_TYPES = new Set<unknown>(["TREND", "COMPARISON", "TOP_PRODUCTS", "SUMMARY"]);

/**
 * Keeps the first 5 lines with a known type and a text headline (or
 * `content`); the description, when there is one, goes in `metadata`.
 */
export function toInsights(reply: InsightReply): GeneratedInsight[] {
  return reply
    .filter((r) => INSIGHT_TYPES.has(r.type) && (typeof r.headline === "string" || typeof r.content === "string"))
    .slice(0, 5)
    .map((r) => ({
      type: r.type as GeneratedInsight["type"],
      content: (typeof r.headline === "string" && r.headline) || (typeof r.content === "string" && r.content) || "",
      generationMethod: "llm" as const,
      ...(r.description ? { metadata: { description: r.description } } : {}),
    }));
}
