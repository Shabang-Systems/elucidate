import type { Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import type { Typography } from "../style";

// Distance from the top of an imported text box to its first baseline, in em.
export const pdfBaseline = .9;

export type GlyphPath = { d: string; x: number; y: number };
export type GlyphAlphabet = Map<string, { d: string; width: number }>;
export type GlyphRun = {
  alphabet?: GlyphAlphabet;
  spacing?: number;
  wordSpacing?: number;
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

// Reuse a subset's own outlines only for simple one-glyph-per-character
// edits. Shaping, multiline layout and missing glyphs stay with the browser.
export function displayGlyphs(run: GlyphRun, text: string) {
  if (text === run.text) return run.paths.length ? run : undefined;
  if (!run.alphabet || !/^[ -~]+$/.test(text)) return;
  const paths: GlyphPath[] = [];
  let x = 0;
  for (const char of text) {
    const glyph = run.alphabet.get(char);
    if (!glyph) return;
    if (glyph.d) paths.push({ d: glyph.d, x, y: 0 });
    x += glyph.width + (run.spacing ?? 0);
    if (char === " ") x += run.wordSpacing ?? 0;
  }
  return { paths, transform: run.transform };
}
