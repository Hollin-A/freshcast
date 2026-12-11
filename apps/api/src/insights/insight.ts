import type { Insight } from "@freshcast/shared";

/** An Insight before it's stored. */
export interface GeneratedInsight {
  type: Insight["type"];
  content: string;
  generationMethod: Insight["generationMethod"];
  metadata?: Record<string, unknown>;
}
