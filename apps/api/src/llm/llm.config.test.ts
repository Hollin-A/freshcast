import { describe, expect, it } from "vitest";
import { DEFAULT_LLM_CONFIG, llmConfigFromEnv } from "./llm.config.js";

const allOn = { LLM_NATURAL_LANGUAGE_ENABLED: true, LLM_INSIGHTS_ENABLED: true, LLM_CHAT_ENABLED: true };

describe("llmConfigFromEnv", () => {
  it("turns every feature on when every switch is on", () => {
    expect(llmConfigFromEnv(allOn)).toEqual(DEFAULT_LLM_CONFIG);
  });

  it("maps each switch to its feature", () => {
    expect(llmConfigFromEnv({ ...allOn, LLM_NATURAL_LANGUAGE_ENABLED: false }).enabled).toEqual({
      natural_language: false,
      insights: true,
      chat: true,
    });
    expect(llmConfigFromEnv({ ...allOn, LLM_INSIGHTS_ENABLED: false }).enabled.insights).toBe(false);
    expect(llmConfigFromEnv({ ...allOn, LLM_CHAT_ENABLED: false }).enabled.chat).toBe(false);
  });
});
