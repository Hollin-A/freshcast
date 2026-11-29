import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { envSchema } from "./env.schema.js";

// Secrets resolved on demand through SecretsService (ADR-018), so they sit
// outside envSchema but still belong in the template.
const ON_DEMAND_SECRETS = ["ANTHROPIC_API_KEY"];

/** Variable names in the template, set (`KEY=`) or commented out (`# KEY=`). */
function templateKeys(): string[] {
  const text = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
  return [...text.matchAll(/^(?:# )?([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]);
}

describe("apps/api/.env.example", () => {
  it("lists every variable envSchema reads, and nothing else", () => {
    const expected = [...Object.keys(envSchema.shape), ...ON_DEMAND_SECRETS].sort();
    expect(templateKeys().sort()).toEqual(expected);
  });

  it("passes validation with its required values filled in", () => {
    const text = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
    const set = Object.fromEntries(
      [...text.matchAll(/^([A-Z][A-Z0-9_]*)=(.*)$/gm)].map((match) => [match[1], match[2]])
    );
    expect(() => envSchema.parse({ ...set, AUTH_SECRET: "a".repeat(32) })).not.toThrow();
  });
});
