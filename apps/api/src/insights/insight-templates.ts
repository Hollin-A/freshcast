import type { GeneratedInsight } from "./insight.js";
import { sum, WEEKDAY_NAMES, type WeekFigures } from "./week-figures.js";

// The template Insights, moved from the Legacy API's
// services/insight-generator.ts `generateInsights` (#39). The wording,
// thresholds and rounding are unchanged (ADR-023 §2). Only the first
// Insight of each type is stored, so the second SUMMARY never shows.

/** The template Insights for a week with sales. */
export function templateInsights(week: WeekFigures): GeneratedInsight[] {
  const insights: GeneratedInsight[] = [];
  const previous = new Map(week.previousWeek.map((p) => [p.productId, p.quantity]));

  // TREND insights: per-product week-over-week changes
  for (const current of week.thisWeek) {
    const prev = previous.get(current.productId);
    if (!prev) continue;

    const change = ((current.quantity - prev) / prev) * 100;
    const rounded = Math.round(Math.abs(change));

    if (rounded >= 10) {
      const direction = change > 0 ? "up" : "down";
      insights.push({
        type: "TREND",
        content: `${current.name} sales ${direction} ${rounded}%`,
        generationMethod: "template",
        metadata: {
          productId: current.productId,
          change: Math.round(change),
          description: change > 0 ? "Biggest mover this week." : "Worth keeping an eye on.",
        },
      });
    }
  }

  // COMPARISON: overall week-over-week
  const thisTotal = sum(week.thisWeek);
  const prevTotal = sum(week.previousWeek);

  if (prevTotal > 0) {
    const overallChange = ((thisTotal - prevTotal) / prevTotal) * 100;
    const rounded = Math.round(Math.abs(overallChange));
    if (rounded >= 5) {
      const direction = overallChange > 0 ? "up" : "down";
      insights.push({
        type: "COMPARISON",
        content: `Total sales ${direction} ${rounded}% vs last week`,
        generationMethod: "template",
        metadata: {
          thisTotal: Math.round(thisTotal),
          prevTotal: Math.round(prevTotal),
          description: overallChange > 0 ? "Momentum is building." : "Might be seasonal.",
        },
      });
    }
  }

  // TOP_PRODUCTS: concentration
  const sorted = [...week.thisWeek].sort((a, b) => b.quantity - a.quantity);
  if (sorted.length >= 3) {
    const top3Total = sum(sorted.slice(0, 3));
    const concentration = Math.round((top3Total / thisTotal) * 100);
    insights.push({
      type: "TOP_PRODUCTS",
      content: `Top 3 drive ${concentration}% of volume`,
      generationMethod: "template",
      metadata: { concentration, topProducts: sorted.slice(0, 3).map((p) => p.name), description: "Focus your prep there." },
    });
  }

  // SUMMARY: weekly aggregate
  const productCount = week.thisWeek.length;
  insights.push({
    type: "SUMMARY",
    content: `${Math.round(thisTotal)} units this week`,
    generationMethod: "template",
    metadata: {
      totalUnits: Math.round(thisTotal),
      productCount,
      description: `Across ${productCount} product${productCount !== 1 ? "s" : ""}.`,
    },
  });

  // Weekday pattern: find strongest and weakest days
  if (week.days.length >= 3) {
    let maxDay = 0,
      maxQty = 0,
      minDay = 0,
      minQty = Infinity;
    for (const { weekday, quantity } of week.days) {
      if (quantity > maxQty) {
        maxDay = weekday;
        maxQty = quantity;
      }
      if (quantity < minQty) {
        minDay = weekday;
        minQty = quantity;
      }
    }
    if (maxQty > minQty) {
      insights.push({
        type: "SUMMARY",
        content: `${WEEKDAY_NAMES[maxDay]} is your strongest day`,
        generationMethod: "template",
        metadata: {
          strongestDay: WEEKDAY_NAMES[maxDay],
          slowestDay: WEEKDAY_NAMES[minDay],
          description: `${WEEKDAY_NAMES[minDay]} is your slowest.`,
        },
      });
    }
  }

  return insights;
}
