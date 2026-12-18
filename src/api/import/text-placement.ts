import { measureTextHeight, naturalTextSize } from "../../components/text-metrics";
import type { Box } from "../scene";
import type { Typography } from "../style";

type Metrics = { width: number; height: number; baseline?: number; lines?: number };
type Format = Pick<Typography, "size" | "align" | "vertical" | "lineHeight">;

type Wrap = "fixed" | "none" | "auto" | "fallback";

// Windows Calibri ascender in em units, also used for substituted equation labels.
export const officeAscent = 1950 / 2048;

// Measuring a run before its italic face loads can bake a fallback baseline into the deck.
export function loadOfficeFonts(fonts: Pick<FontFaceSet, "load">) {
  return Promise.all(["normal", "bold", "italic", "italic bold"].map(face =>
    fonts.load(`${face} 16px Carlito`)));
}

// Percentage spacing advances by 1.2 em at 100%. Office snaps each
// baseline to a whole point, reserving the Calibri descent below it.
export function officeBaseline(type: Format, point: number, index: number) {
  const advance = type.lineHeight * type.size / 100;
  const normal = 1.2 * type.size;
  const first = Math.max(.75 * advance, Math.min(advance, normal) - normal * 550 / 2500);
  return Math.round((first + index * advance) / point) * point;
}

// The Office baseline correction is a translation for a fixed-size text box.
// Undo it when writing the native shape so repeated imports cannot accumulate it.
export function officeTextBox(box: Box, type: Typography, text: string, scale: number, wrap: Wrap, mode: "read" | "read-exact" | "write") {
  const writing = mode === "write";
  const uniform = (type.font === "Carlito" || type.font === "Calibri") &&
    !type.runs?.some(mark => mark.size || mark.font);
  if (writing && !uniform) return box;
  const natural = naturalTextSize(text, type, uniform);
  const lines = uniform ? text.split("\n").length : 1;
  const point = 12700 * scale;
  const area = placeTextBox(box, type, { ...natural, lines }, wrap, point, (width, fragments) =>
    measureTextHeight(text, width, type, fragments), mode === "read-exact");
  // A single editable paragraph has one line height. Match the first and
  // last wrapped baselines, leaving explicit point spacing unchanged.
  if (mode === "read" && natural.baseline !== undefined && type.vertical === "top" && natural.width > area.width) {
    const row = natural.height / lines;
    const rows = Math.max(lines, Math.round(measureTextHeight(text, area.width, type) / row));
    if (rows < 2 || !Number.isFinite(rows)) return area;
    const span = officeBaseline(type, point, rows - 1) - officeBaseline(type, point, 0);
    // Two independently rounded endpoints can exaggerate the spacing
    // in short blocks. Keep playback within half a point per line.
    if (Math.abs(span / (rows - 1) - type.lineHeight * type.size / 100) > point / 2) return area;
    const fitted = 100 * span / ((rows - 1) * type.size);
    if (fitted >= 50 && fitted <= 500 && Math.abs(fitted - type.lineHeight) > .001) {
      type.lineHeight = fitted;
      const next = naturalTextSize(text, type, true);
      area.y += natural.baseline - next.baseline! + (lines - 1) * (next.height - natural.height) / lines;
    }
  }
  return writing ? { ...box, y: box.y - (area.y - box.y) } : area;
}

export function placeTextBox(box: Box, type: Format, natural: Metrics, wrap: Wrap,
  point: number, measureHeight: (width: number, fragments?: number[]) => number, exact = false) {
  const area = { ...box };
  const { width, height } = box;
  const { width: measured, lines = 1 } = natural;
  // The unwrapped probe measures all explicit rows, with its marker on
  // the last one. Office positions the block from the first baseline.
  const line = natural.height / lines;
  const baseline = natural.baseline === undefined ? undefined : natural.baseline - (lines - 1) * line;
  const { size } = type;
  const fraction = type.vertical === "bottom" ? 1 : type.vertical === "middle" ? .5 : 0;
  // Absorb small fallback-font overflows only when wrapping would exceed
  // the authored box. A spare line is often intentional in slide titles.
  const close = (wrap === "auto" || wrap === "fallback") && measured > width && measured < 1.1 * width;
  // A substitute can squeeze a word into the fractional point at the right edge.
  // Keep the original bounds unless the narrower measure actually reflows a row.
  const whole = Math.floor(width / point) * point;
  const compare = wrap === "fallback" && baseline !== undefined && measured > width && type.align === "left" &&
    whole > 0 && width - whole > 0 && width - whole < point;
  const original: number[] | undefined = compare ? [] : undefined;
  const wrapped = close || compare ? measureHeight(width, original) : 0;
  if (original && wrapped <= Math.ceil(height)) {
    const candidate: number[] = [];
    if (measureHeight(whole, candidate) === wrapped && original.some((length, i) => length !== candidate[i])) {
      area.width = whole;
    }
  }
  if (measured > width && (wrap === "none" || (close && wrapped > Math.ceil(height)))) {
    area.width = measured + size * .1;
    area.x -= (area.width - width) * (type.align === "center" ? .5 : type.align === "right" ? 1 : 0);
  }
  if (baseline === undefined) return area;

  // Calibri's Windows ascender and descender are 1950 and 550 per 2048
  // units. Wrapped rows in the Office output start on whole point baselines.
  const ascent = officeAscent * size, descent = 550 * size / 2048;
  const spacing = type.lineHeight / 120;
  const leading = (spacing - 1) * (ascent + descent);
  const multiline = measured > area.width || lines > 1;
  const target = spacing > 1 ? ascent + leading / 2 : ascent + leading;
  // Exact spacing divides the first line by the font ascender ratio.
  // The last line still reserves the unscaled font descent.
  const top = exact ? size * type.lineHeight / 100 * ascent / (ascent + descent)
    : measured > area.width ? officeBaseline(type, point, 0)
    : multiline ? Math.round(target / point) * point : spacing > 1 ? target : ascent * spacing;
  area.y += (1 - fraction) * (top - baseline);
  if (fraction) {
    // TextBox reserves scrollHeight, which can exceed the CSS line box
    // when ink extends into the leading. Count extra rows only when the text wraps.
    const block = multiline && wrapped ? wrapped : measureHeight(area.width);
    const free = Math.max(0, height - block);
    const rows = measured > area.width ? Math.max(lines, Math.round(block / line)) : lines;
    const last = baseline + (rows - 1) * line;
    area.y += fraction * (height - descent * (exact ? 1 : spacing) - free - last);
  }
  return area;
}
