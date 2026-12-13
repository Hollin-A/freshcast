import { Logger } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeLlmAdapter } from "../llm/fake-llm.adapter.js";
import { DEFAULT_LLM_CONFIG } from "../llm/llm.config.js";
import { LlmService } from "../llm/llm.service.js";
import { InsightGenerator } from "./insight-generator.js";
import { templateInsights } from "./insight-templates.js";
import type { WeekFigures } from "./week-figures.js";

const WEEK: WeekFigures = {
  thisWeek: [
    { productId: "eggs", name: "Eggs", quantity: 30 },
    { productId: "bread", name: "Bread", quantity: 10 },
  ],
  previousWeek: [{ productId: "eggs", name: "Eggs", quantity: 20 }],
  days: [
    { weekday: 1, quantity: 15 },
    { weekday: 3, quantity: 5 },
    { weekday: 5, quantity: 20 },
  ],
};

describe("InsightGenerator", () => {
  let llm: FakeLlmAdapter;
  let generator: InsightGenerator;
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    llm = new FakeLlmAdapter();
    generator = new InsightGenerator(new LlmService(llm, { ...DEFAULT_LLM_CONFIG, deadlineMs: 50 }));
    log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const generatedLine = () => log.mock.calls.find((call: unknown[]) => call[1] === "Insights generated")?.[0];

  it("uses Claude's Insights when the reply is valid", async () => {
    llm.replyJson([{ type: "TREND", headline: "Eggs up 50%", description: "Prep more eggs." }]);

    expect(await generator.generate(WEEK)).toEqual([
      { type: "TREND", content: "Eggs up 50%", generationMethod: "llm", metadata: { description: "Prep more eggs." } },
    ]);
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0]).toMatchObject({ maxTokens: 512 });
    expect(generatedLine()).toEqual({ data: { generationMethod: "llm", count: 1 } });
  });

  it.each([
    ["unconfigured", (fake: FakeLlmAdapter) => fake.unconfigured()],
    ["upstream", (fake: FakeLlmAdapter) => fake.fail()],
    ["upstream", (fake: FakeLlmAdapter) => fake.hang()],
    ["invalid_output", (fake: FakeLlmAdapter) => fake.reply("Here are your insights!")],
    ["invalid_output", (fake: FakeLlmAdapter) => fake.replyJson({ type: "TREND" })],
    ["refused", (fake: FakeLlmAdapter) => fake.refuse()],
  ])("falls back to the templates when the call is %s", async (reason, script) => {
    script(llm);

    const insights = await generator.generate(WEEK);

    expect(insights).toEqual(templateInsights(WEEK));
    expect(insights.every((i) => i.generationMethod === "template")).toBe(true);
    expect(generatedLine()).toEqual({
      data: { generationMethod: "template", count: insights.length, fallbackReason: reason },
    });
  });

  it("falls back to the templates without calling Claude when its kill switch is off", async () => {
    const config = { ...DEFAULT_LLM_CONFIG, enabled: { ...DEFAULT_LLM_CONFIG.enabled, insights: false } };
    generator = new InsightGenerator(new LlmService(llm, config));

    expect(await generator.generate(WEEK)).toEqual(templateInsights(WEEK));
    expect(llm.calls).toEqual([]);
    expect(generatedLine()).toMatchObject({ data: { generationMethod: "template", fallbackReason: "disabled" } });
  });
});
