import { describe, expect, it } from "vitest";
import { cn, typeScale } from "../utils";

describe("cn", () => {
  it.each(typeScale)("keeps text-%s next to a text colour", (size) => {
    expect(cn(`text-${size} text-text-headings`)).toBe(`text-${size} text-text-headings`);
  });

  it("lets a later type-scale size replace an earlier one", () => {
    expect(cn("text-body-md", "text-title-lg")).toBe("text-title-lg");
  });

  it("lets a later radius step replace an earlier one", () => {
    expect(cn("rounded-lg", "rounded-xxs")).toBe("rounded-xxs");
    expect(cn("rounded-sm", "rounded-round")).toBe("rounded-round");
  });
});
