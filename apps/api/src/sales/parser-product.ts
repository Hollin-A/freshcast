/** A Product as the sales parsers see it. */
export interface ParserProduct {
  id: string;
  name: string;
  defaultUnit: string | null;
}
