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
  const { alphabet, positions, text: source } = run;
  if (!alphabet || !text) return;
  if (/[\p{C}\p{M}\p{Zl}\p{Zp}]/u.test(text)) return;
  if (!run.vertical && /[^ -~°·\u2000-\u206f\u3000-\u303f\p{Zs}\p{Sc}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Sm}\u{1D400}-\u{1D7FF}]/u.test(text)) return;

  // Keep the PDF's spacing in unchanged regions. Insertions use the
  // font's own advances and shift the remaining text as a unit.
  // The importer records one origin per Unicode scalar, including symbols
  // represented by a surrogate pair in a JavaScript string.
  const original = Array.from(source), edited = Array.from(text);
  let prefix = 0, tail = edited.length;
  const delta = original.length - edited.length;
  if (positions && delta) {
    while (prefix < edited.length && edited[prefix] === original[prefix]) prefix++;
    while (tail > prefix && tail + delta > prefix && edited[tail - 1] === original[tail + delta - 1]) tail--;
  }
  const paths: GlyphPath[] = [];
  let advance = positions?.[0] ?? 0;
  for (let i = 0; i < edited.length; i++) {
    const char = edited[i];
    const index = !delta || i < prefix ? i : i >= tail ? i + delta : -1;
    const glyph = alphabet.get(char) ?? (char === " " ? alphabet.get("\u00a0") : undefined);
    if (glyph?.d) paths.push({ d: glyph.d, ...glyphPosition(advance, glyph.origin) });
    const previous = original[index];
    if (positions && previous === char) {
      if (!glyph && char !== " ") return;
      advance += positions[index + 1] - positions[index];
      continue;
    }
    if (!glyph) return;
    // A PDF space can be a positioning gap with no glyph at all. When
    // replacing it, discard the gap and use the new character's advance.
    const prior = positions && index >= 0 && previous !== " " && char !== " " && alphabet.get(previous);
    if (positions && prior) {
      advance += positions[index + 1] - positions[index] + (glyph.width - prior.width);
    } else {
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
