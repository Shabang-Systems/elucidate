import { contours, transformKnot, type Knot } from "../path";
import { pdfPaint } from "./pdf-graphics";
import { glyphProgram, type GlyphProgram } from "./pdf-glyph-program";
import { embeddedFamily } from "./pdf-fonts";
import type { Embedded } from "./pdf-font-map";
import { OPS, type Page } from "../../../vendor/pdfjs/pdf.min.mjs";
import { pageGlyphs, pdfBaseline, type GlyphAlphabet, type GlyphPath } from "./pdf-glyphs";
import { defaultText, defaultType, type Typography } from "../style";
import type { Artwork, Graphics } from "./pdf";

type Glyph = {
  fontChar: string;
  operatorListId?: string;
  accent?: { fontChar: string; offset: { x: number; y: number } };
  unicode: string;
  width: number;
  isSpace: boolean;
};
type Font = Embedded & {
  charProcOperatorList?: Record<string, GlyphProgram>;
  name?: string;
  bold?: boolean;
  italic?: boolean;
  vertical?: boolean;
  fontMatrix?: number[];
};

// Identical font names can refer to unrelated subsets, even on one page.
const alphabets = new WeakMap<Font, GlyphAlphabet>();

export const textDefaults = {
  textClip: undefined as Knot[][] | undefined,
  line: new DOMMatrix(),
  advance: 0,
  leading: 0,
  rise: 0,
  spacing: 0,
  word: 0,
  scale: 1,
  mode: 0,
  font: {} as Font,
  size: 12,
};

export async function textOperator(page: Page, items: Artwork[], state: Graphics, op: number, args: unknown[]) {
  const [x, y] = args as number[];
  if (op === OPS.beginText || op === OPS.setTextMatrix) {
    state.line = new DOMMatrix(op === OPS.beginText ? undefined : (args as number[]));
    state.advance = 0;
  } else if (op === OPS.endText && state.textClip) {
    // All runs in a text object form a single mask, applied only after ET.
    state.clips = [...(state.clips ?? []), { contours: state.textClip, evenOdd: false }];
    state.textClip = undefined;
  } else if (op === OPS.setFont) {
    // PDF.js can return an error string when a font fails to load.
    const font = await new Promise<unknown>(resolve => page.commonObjs.get(String(x), resolve));
    state.font = font && typeof font === "object" ? font as Font : {};
    state.size = y;
  } else if (op === OPS.setLeading) state.leading = x;
  else if (op === OPS.setTextRise) state.rise = x;
  else if (op === OPS.setTextRenderingMode) state.mode = x;
  else if (op === OPS.setCharSpacing) state.spacing = x;
  else if (op === OPS.setWordSpacing) state.word = x;
  else if (op === OPS.setHScale) state.scale = x / 100;
  else if ([OPS.nextLine, OPS.moveText, OPS.setLeadingMoveText].includes(op)) {
    if (op === OPS.setLeadingMoveText) state.leading = -y;
    state.line = op === OPS.nextLine ? state.line.translate(0, -state.leading) : state.line.translate(x, y);
    state.advance = 0;
  } else if (op === OPS.showText) {
    const matrix = state.transform.multiply(state.line).translate(state.advance, state.rise);
    let advance = 0,
      text = "";
    const paths: GlyphPath[] = [];
    const alphabet = alphabets.get(state.font) ?? new Map();
    alphabets.set(state.font, alphabet);
    let complete = true;
    let metricsOnly = true;
    const outline = (char: string, x: number, y: number) => {
      const key = state.font.loadedName + "_path_" + char;
      const d = page.commonObjs.has(key) && page.commonObjs.get(key);
      if (typeof d === "string" && d) paths.push({ d, x, y });
      else complete = false;
    };
    const glyphs = args[0] as (Glyph | number)[];
    // TJ numbers adjust the next origin, sometimes standing in for an
    // entire space. Keep those positions in em units with the page cache.
    let positions: number[] | undefined = state.size && glyphs.some(g => typeof g === "number") ? [] : undefined;
    for (const glyph of glyphs) {
      if (typeof glyph === "number") {
        if (glyph < -200 && !text.endsWith(" ")) {
          positions?.push(advance / state.size);
          text += " ";
        }
        advance -= (glyph * state.size) / 1000;
      } else {
        // Multi-character glyphs cannot be indexed by character after an edit.
        if (glyph.unicode.length !== 1) positions = undefined;
        positions?.push(advance / state.size);
        const start = paths.length;
        if (glyph.unicode.trim() && state.size) {
          const position = advance / state.size;
          const program = glyph.operatorListId && state.font.charProcOperatorList?.[glyph.operatorListId];
          // Some PDFs draw the letters as paths and add a searchable Type 3
          // layer whose glyphs carry widths only. Substituting ink doubles it.
          if (!program || program.fnArray.some(op => op !== OPS.setCharWidth && op !== OPS.setCharWidthAndBounds))
            metricsOnly = false;
          const d = program && glyphProgram(program, state.font.fontMatrix);
          if (d) paths.push({ d, x: position, y: 0 });
          else if (!program || d === undefined) outline(glyph.fontChar, position, 0);
          const accent = glyph.accent;
          if (accent) outline(accent.fontChar, position + accent.offset.x, accent.offset.y);
        }
        text += glyph.unicode.replace(/[\x00-\x1f\x7f-\x9f]/g, "\ufffd");
        const width = glyph.width * (state.font.fontMatrix?.[0] ?? 0.001);
        if (glyph.unicode === " " || glyph.unicode === "\u00a0" || (glyph.unicode.length === 1 && !glyph.accent && paths.length === start + 1)) {
          alphabet.set(glyph.unicode, { width, d: paths[start]?.d ?? "" });
        }
        advance += width * state.size + state.spacing + (glyph.isSpace ? state.word : 0);
      }
    }
    state.advance += advance * state.scale;
    if ((state.mode & 4) && paths.length) {
      const { intersectFill } = await import("./pdf-intersection");
      const basis = matrix.scale(state.scale * state.size, state.size);
      state.textClip ??= [];
      for (const glyph of paths) {
        const placement = basis.translate(glyph.x, glyph.y);
        const nodes = intersectFill(glyph.d, false, []);
        for (const node of nodes) transformKnot(node, placement);
        state.textClip.push(...contours(nodes));
      }
    }
    if (metricsOnly || !text.trim() || state.mode % 4 === 3 || !state.size) return;
    const name = state.font.name ?? "";
    const bold = state.font.bold || /bold|black/i.test(name),
      italic = state.font.italic || /italic|oblique/i.test(name);
    const face = bold ? (italic ? "boldItalic" : "bold") : italic ? "italic" : "regular";
    const legacyFont = /times|serif/i.test(name)
      ? "Times New Roman"
      : /courier|mono/i.test(name)
        ? "Courier New"
        : "Arial";
    const family = await embeddedFamily(state.font);
    const font = family && name ? name.replace(/^[A-Z]{6}\+/, "") : legacyFont;
    const size = Math.max(1, Math.min(1024, Math.abs(state.size) * Math.hypot(matrix.c, matrix.d)));
    const typography: Typography = { ...defaultType, font, face, size, lineHeight: 110, vertical: "top" };
    const mode = state.mode % 4;
    const { style: paint, opacity } = pdfPaint(state, mode !== 1, mode !== 0);
    const style = { ...defaultText, ...paint, stroke: mode ? paint.stroke : defaultText.stroke, typography };
    const width = Math.max(size, Math.abs(advance * state.scale) * Math.hypot(matrix.a, matrix.b) * 1.08);
    const height = size * 1.1;
    // Text matrices position a baseline. The editor rotates about the box center.
    const angle = Math.atan2(matrix.b, matrix.a);
    const rise = size * pdfBaseline - height / 2;
    const x = matrix.e + ((Math.cos(angle) - 1) * width) / 2 + Math.sin(angle) * rise;
    const y = matrix.f + (Math.sin(angle) * width) / 2 - Math.cos(angle) * rise - height / 2;
    if (family || (complete && paths.length)) {
      // Strip the box rotation (already applied by SceneObject), preserving
      // horizontal stretch, skew, kerning and the PDF baseline in em units.
      const basis = new DOMMatrix([matrix.a, matrix.b, matrix.c, matrix.d, 0, 0]);
      const m = new DOMMatrix()
        .rotate((-angle * 180) / Math.PI)
        .multiply(basis)
        .scale((state.scale * state.size) / size, state.size / size);
      const transform = `matrix(${m.a} ${m.b} ${m.c} ${m.d} 0 ${pdfBaseline})`;
      positions?.push(advance / state.size);
      pageGlyphs(page).set(items.length, {
        positions,
        transform,
        alphabet,
        spacing: state.spacing / state.size,
        wordSpacing: state.word / state.size,
        paths: complete ? paths : [],
        text,
        font,
        legacyFont,
        family,
        face,
      });
    }
    items.push({
      x,
      y,
      width,
      height,
      rotation: (angle * 180) / Math.PI,
      style,
      content: { kind: "text", text },
      opacity,
    });
  }
}
