import { describe, expect, it } from "vitest";
import { KILL_SWITCHES, switchesOff, validateEnv } from "./env.schema.js";

const DATABASE_URL = "postgresql://user:pass@localhost:5432/freshcast";
const AUTH_SECRET = "a".repeat(32);
const required = { DATABASE_URL, AUTH_SECRET };

describe("validateEnv", () => {
  it("applies defaults when only the required values are set", () => {
    expect(validateEnv(required)).toEqual({
      NODE_ENV: "development",
      PORT: 4000,
      DATABASE_URL,
      AUTH_SECRET,
      AWS_REGION: "ap-southeast-2",
      LLM_NATURAL_LANGUAGE_ENABLED: true,
      LLM_INSIGHTS_ENABLED: true,
      LLM_CHAT_ENABLED: true,
    });
  });

  it("coerces PORT from a string", () => {
    expect(validateEnv({ ...required, PORT: "8080" }).PORT).toBe(8080);
  });

  it("names a missing DATABASE_URL in the error", () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL[\s\S]*is required|is required[\s\S]*DATABASE_URL/);
  });

  it("rejects a non-Postgres DATABASE_URL", () => {
    expect(() => validateEnv({ ...required, DATABASE_URL: "mysql://localhost/db" })).toThrow(
      /postgres/
    );
  });

  it("rejects an out-of-range PORT", () => {
    expect(() => validateEnv({ ...required, PORT: "70000" })).toThrow(/PORT/);
  });

  it("names a missing AUTH_SECRET in the error", () => {
    expect(() => validateEnv({ DATABASE_URL })).toThrow(/AUTH_SECRET/);
  });

  it("rejects a short AUTH_SECRET", () => {
    expect(() => validateEnv({ DATABASE_URL, AUTH_SECRET: "too-short" })).toThrow(/32 characters/);
  });

  describe("kill switches", () => {
    it("lists every *_ENABLED variable", () => {
      expect(KILL_SWITCHES).toEqual(["LLM_NATURAL_LANGUAGE_ENABLED", "LLM_INSIGHTS_ENABLED", "LLM_CHAT_ENABLED"]);
    });

    it("reads true and false", () => {
      const env = validateEnv({ ...required, LLM_CHAT_ENABLED: "false", LLM_INSIGHTS_ENABLED: "true" });
      expect(env.LLM_CHAT_ENABLED).toBe(false);
      expect(env.LLM_INSIGHTS_ENABLED).toBe(true);
    });

    it.each(["", "0", "1", "no", "off", "FALSE"])("rejects %j, naming the switch", (value) => {
      expect(() => validateEnv({ ...required, LLM_CHAT_ENABLED: value })).toThrow(
        /must be true or false[\s\S]*LLM_CHAT_ENABLED/
      );
    });

    it("names the switches that are off", () => {
      const env = validateEnv({ ...required, LLM_NATURAL_LANGUAGE_ENABLED: "false", LLM_CHAT_ENABLED: "false" });
      expect(switchesOff(env)).toEqual(["LLM_NATURAL_LANGUAGE_ENABLED", "LLM_CHAT_ENABLED"]);
    });
  });
});
