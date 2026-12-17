import type { Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import type { Typography } from "../style";

export type GlyphPath = { d: string; x: number; y: number };
export type GlyphRun = {
  paths: GlyphPath[];
  transform: string;
  text: string;
  font: string;
  legacyFont: string;
  family?: string;
  face: Typography["face"];
};

// Keep each glyph's vector data in the PDF cache. The deck stores only text
// and its source index, so a repeated letter never bloats the layout file.
const outlines = new WeakMap<Page, Map<number, GlyphRun>>();
export function pageGlyphs(page: Page) {
  let runs = outlines.get(page);
  if (!runs) {
    runs = new Map<number, GlyphRun>();
    outlines.set(page, runs);
  }
  return runs;
}
