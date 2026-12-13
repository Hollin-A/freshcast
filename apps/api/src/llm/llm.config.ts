import type { Env, KillSwitch } from "../config/env.schema.js";
import type { LlmFeature } from "./llm.types.js";

/** Settings for every LLM call. Tests provide their own under `LLM_CONFIG`. */
export interface LlmConfig {
  /** The Legacy snapshot; the Haiku 5.5 evaluation is #147. */
  model: string;
  /**
   * Wall-clock limit per call, retries included. It leaves time for the
   * feature's fallback before the ALB's 60 s idle timeout.
   */
  deadlineMs: number;
  /** SDK retries (429, 5xx, connection errors) inside the deadline. */
  maxRetries: number;
  /** Each feature's kill switch (ADR-026). An off feature never calls Claude. */
  enabled: Record<LlmFeature, boolean>;
}

export const LLM_CONFIG = Symbol("LLM_CONFIG");

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  model: "claude-haiku-4-5-20251001",
  deadlineMs: 20_000,
  maxRetries: 2,
  enabled: { natural_language: true, insights: true, chat: true },
};

/** The env var that switches each feature, so a new feature needs one to typecheck. */
export const LLM_SWITCHES: Record<LlmFeature, KillSwitch> = {
  natural_language: "LLM_NATURAL_LANGUAGE_ENABLED",
  insights: "LLM_INSIGHTS_ENABLED",
  chat: "LLM_CHAT_ENABLED",
};

/** The default config with the switches read from the environment. */
export function llmConfigFromEnv(env: Pick<Env, KillSwitch>): LlmConfig {
  const enabled = Object.fromEntries(
    Object.entries(LLM_SWITCHES).map(([feature, key]) => [feature, env[key]])
  ) as Record<LlmFeature, boolean>;
  return { ...DEFAULT_LLM_CONFIG, enabled };
}
