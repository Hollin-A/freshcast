import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Token-pair contrast for the Brand (ADR-024 §4). axe checks the text a story
// renders; this checks the pairs axe can't see (data, focus and borders) and
// every intended text pair, in both Appearances, straight from brand.css.

const css = readFileSync(resolve(__dirname, "../../../../packages/brand/brand.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "");

function declarations(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`brand.css has no ${selector} block`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const map = new Map<string, string>();
  for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    map.set(name, value.trim());
  }
  return map;
}

const light = declarations(":root");
const appearances = {
  light,
  dark: new Map([...light, ...declarations('[data-appearance="dark"]')]),
};

type Rgba = [number, number, number, number];

function resolveColor(tokens: Map<string, string>, name: string, seen: string[] = []): Rgba {
  if (seen.includes(name)) throw new Error(`Circular token ${[...seen, name].join(" -> ")}`);
  const value = tokens.get(name);
  if (!value) throw new Error(`brand.css doesn't define ${name}`);
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return resolveColor(tokens, ref[1], [...seen, name]);
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = value.match(/^rgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\)$/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4])];
  throw new Error(`Can't read ${name}: ${value}`);
}

// A translucent colour is seen over what's behind it.
function over([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
}

function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(tokens: Map<string, string>, fg: string, bg: string): number {
  const page = resolveColor(tokens, "--surface-page");
  const background = over(resolveColor(tokens, bg), page);
  const foreground = over(resolveColor(tokens, fg), background);
  const [hi, lo] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs = (foregrounds: string[], backgrounds: string[]) =>
  foregrounds.flatMap((fg) => backgrounds.map((bg) => [fg, bg] as const));

const readingSurfaces = [
  "--surface-page",
  "--surface-primary",
  "--surface-container-layer-1",
  "--surface-container-layer-2",
  "--surface-modal",
];

// 4.5:1, the AA minimum for body-size text
const textPairs = [
  ...pairs(["--text-headings"], [...readingSurfaces, "--surface-container-layer-3", "--surface-container-layer-4"]),
  ...pairs(["--text-body", "--text-labels", "--text-action"], readingSurfaces),
  ...pairs(["--text-headings", "--text-action"], ["--surface-container-secondary"]),
  ...pairs(["--text-error"], [...readingSurfaces, "--surface-error"]),
  ...pairs(["--text-success"], [...readingSurfaces, "--surface-success"]),
  ...pairs(["--text-warning"], [...readingSurfaces, "--surface-warning"]),
  ...pairs(["--text-information"], [...readingSurfaces, "--surface-information"]),
  ...pairs(["--text-on-action"], [
    "--button-surface-primary",
    "--button-surface-primary-hover",
    "--button-surface-primary-pressed",
    "--button-surface-destructive",
    "--button-surface-destructive-hover",
    "--button-surface-destructive-pressed",
    "--surface-inverse",
    "--surface-inverse-raised",
  ]),
  ...pairs(["--button-text-secondary-on-action"], [
    "--button-surface-secondary",
    "--button-surface-secondary-hover",
  ]),
  ...pairs(["--button-text-normal-on-action"], [
    "--button-surface-gray",
    "--button-surface-gray-hover",
    "--button-surface-outline",
    "--button-surface-outline-hover",
    "--button-surface-none-hover",
    "--button-surface-none-pressed",
  ]),
  ...pairs(
    ["--text-highlight", "--text-success-inverse", "--text-error-inverse"],
    ["--surface-inverse", "--surface-inverse-raised"],
  ),
  ["--text-on-highlight", "--text-highlight"],
  ...pairs(["--navbar-normal", "--navbar-active"], ["--navbar-container-surface"]),
  ["--navbar-active", "--navbar-active-surface"],
] as const;

// 3:1, the AA minimum for focus indicators, control boundaries and chart
// marks. --border-primary, --border-separator and the status borders are
// left out on purpose: they outline tinted surfaces and cards that are
// identified by their content, not by the border. A control's edge is what
// identifies it, so --border-input (text fields) and --border-control
// (checkboxes, radios) are in.
const nonTextPairs = [
  ...pairs(["--border-focus", "--border-active", "--border-secondary"], readingSurfaces),
  ...pairs(["--border-input", "--border-control"], readingSurfaces),
  ...pairs(["--button-surface-primary"], ["--surface-page", "--surface-container-layer-1"]),
  ...pairs(["--data-bar", "--data-highlight"], ["--surface-container-layer-1", "--data-track"]),
  ...pairs(["--data-surface-inverse"], ["--surface-inverse", "--surface-inverse-raised"]),
] as const;

describe.each(Object.entries(appearances))("brand.css token pairs, %s", (_, tokens) => {
  it.each(textPairs)("%s on %s reaches 4.5:1", (fg, bg) => {
    expect(contrast(tokens, fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(nonTextPairs)("%s on %s reaches 3:1", (fg, bg) => {
    expect(contrast(tokens, fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
