// Text clean-up for what Vendors type, used by the Legacy API and the API.

/**
 * Strip HTML tags and script content from user input.
 * Prevents XSS when storing and displaying user-provided text.
 */
export function sanitizeText(input: string): string {
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<[^>]*>/g, "")
    .trim();
}

/**
 * The units the rule-based sales parser finds in a Vendor's text, before
 * `normalizeUnit()`. Moved from the Legacy API so the API's parser uses the
 * same list (#38).
 */
export const KNOWN_UNITS = [
  "kg",
  "g",
  "lbs",
  "lb",
  "liters",
  "l",
  "ml",
  "gallons",
  "pieces",
  "pcs",
  "dozen",
  "units",
] as const;

/**
 * Normalize unit strings to a consistent format.
 * Handles variations from both LLM and rule-based parsers.
 */

const UNIT_MAP: Record<string, string> = {
  // Weight
  kg: "kg",
  kgs: "kg",
  kilogram: "kg",
  kilograms: "kg",
  kilo: "kg",
  kilos: "kg",
  g: "g",
  gram: "g",
  grams: "g",
  lb: "lbs",
  lbs: "lbs",
  pound: "lbs",
  pounds: "lbs",

  // Volume
  l: "liters",
  liter: "liters",
  liters: "liters",
  litre: "liters",
  litres: "liters",
  ml: "ml",
  milliliter: "ml",
  milliliters: "ml",
  millilitre: "ml",
  gallon: "gallons",
  gallons: "gallons",

  // Count
  piece: "pieces",
  pieces: "pieces",
  pcs: "pieces",
  pc: "pieces",
  unit: "units",
  units: "units",
  dozen: "dozen",
  bottle: "bottles",
  bottles: "bottles",
  pack: "packs",
  packs: "packs",
  bunch: "bunches",
  bunches: "bunches",
  loaf: "loaves",
  loaves: "loaves",
  can: "cans",
  cans: "cans",
  box: "boxes",
  boxes: "boxes",
  bag: "bags",
  bags: "bags",
  tray: "trays",
  trays: "trays",
  carton: "cartons",
  cartons: "cartons",
};

export function normalizeUnit(unit: string | null | undefined): string | null {
  if (!unit) return null;
  const lower = unit.toLowerCase().trim();
  return UNIT_MAP[lower] ?? lower;
}
