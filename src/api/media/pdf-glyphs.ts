import type { Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import type { Point } from "../scene";
import type { Gradient, Typography } from "../style";

// Distance from the top of an imported text box to its first baseline, in em.
export const pdfBaseline = .9;

export type GlyphPath = { d: string; x: number; y: number };
export type GlyphAlphabet = Map<string, { d: string; width: number; origin?: Point }>;
export type GlyphRun = {
  ink?: { fill: string; gradient: Gradient; width: number; height: number; advanceScale: number };
  vertical?: boolean;
  alphabet?: GlyphAlphabet;
  positions?: number[];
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

// Both source runs and edited runs place outlines in PDF em coordinates.
export function glyphPosition(advance: number, origin?: Point) {
  return origin ? { x: origin.x, y: origin.y + advance } : { x: advance, y: 0 };
}

// Reuse a subset's own outlines only for simple one-glyph-per-character
// edits. Shaping, multiline layout and missing glyphs stay with the browser.
export function displayGlyphs(run: GlyphRun, text: string) {
  if (text === run.text) return run.paths.length ? run : undefined;
  const { alphabet, positions, text: original } = run;
  if (!alphabet || !text) return;
  if (run.vertical ? /[\p{C}\p{M}\p{Zl}\p{Zp}]/u.test(text) : /[^ -~\u00a0]/.test(text)) return;

  // Keep the PDF's spacing in unchanged regions. Insertions use the
  // font's own advances and shift the remaining text as a unit.
  let prefix = 0, tail = text.length;
  const delta = original.length - text.length;
  if (positions && delta) {
    while (prefix < text.length && text[prefix] === original[prefix]) prefix++;
    while (tail > prefix && tail + delta > prefix && text[tail - 1] === original[tail + delta - 1]) tail--;
  }
  const paths: GlyphPath[] = [];
  let advance = positions?.[0] ?? 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const index = !delta || i < prefix ? i : i >= tail ? i + delta : -1;
    const glyph = alphabet.get(char) ?? (char === " " ? alphabet.get("\u00a0") : undefined);
    if (glyph?.d) paths.push({ d: glyph.d, ...glyphPosition(advance, glyph.origin) });
    if (positions && index >= 0 && (original[index] === char || (glyph && glyph.width === alphabet.get(original[index])?.width))) {
      if (!glyph && char !== " ") return;
      advance += positions[index + 1] - positions[index];
    } else {
      if (!glyph) return;
      advance += glyph.width + (run.spacing ?? 0);
      if (char === " ") advance += run.wordSpacing ?? 0;
    }
  }
  // Let an extended label cover its new letters without moving the ramp
  // for replacements that fit the original extent.
  if (run.ink) {
    const axis = run.vertical ? "height" : "width";
    const extent = 2 + Math.abs(advance * run.ink.advanceScale);
    const ink = extent > run.ink[axis] ? { ...run.ink, [axis]: extent } : run.ink;
    return { paths, transform: run.transform, ink };
  }
  return { paths, transform: run.transform };
}
