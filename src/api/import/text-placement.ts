import { emojiPresentation } from "../text-format";
import { visualLines } from "../list";
import { renderedFont } from "../media/font-family";
import { measureTextHeight, naturalTextSize } from "../../components/text-metrics";
import type { Box } from "../scene";
import type { Typography } from "../style";

type Metrics = { width: number; height: number; baseline?: number; lines?: number; emoji?: boolean };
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
export function officeBaseline(type: Format, point: number, index: number, emoji = false) {
  const advance = type.lineHeight * type.size / 100;
  const normal = 1.2 * type.size;
  // Mixed emoji labels reserve about 0.28 em below the baseline in
  // PowerPoint PDF output, even when the emoji ends the line.
  const descent = emoji ? .28 * type.size : normal * 550 / 2500;
  const first = Math.max(.75 * advance, Math.min(advance, normal) - descent);
  return Math.round((first + index * advance) / point) * point;
}

// Hold the first baseline fixed. Use all rows to compare the authored
// spacing with the spacing implied by the two outer baselines.
export function fittedLineHeight(type: Format, point: number, rows: number) {
  if (rows < 2 || !Number.isFinite(rows)) return type.lineHeight;
  const first = officeBaseline(type, point, 0);
  const span = officeBaseline(type, point, rows - 1) - first;
  const advance = span / (rows - 1);
  const authored = type.lineHeight * type.size / 100;
  // The two baselines round independently, so their separation can
  // differ by nearly a full point. A single line gap has no interior
  // baseline to displace. Longer blocks are checked row by row below.
  const fitted = 100 * advance / type.size;
  // Rebuilding a PPTX quantizes percentage spacing to thousandths.
  // Reject a fit that would move the last row again on the next import.
  const encoded = { ...type, lineHeight: Math.round(fitted * 100000 / 120) * 120 / 100000 };
  const rebuilt = officeBaseline(encoded, point, rows - 1) - officeBaseline(encoded, point, 0);
  if (Math.abs(rebuilt - span) > point / 2) return type.lineHeight;
  // Keep authored spacing on a tie. A better last row alone can hide
  // several displaced middle rows, especially in short captions.
  let difference = 0, improved = 0, worsened = 0;
  for (let i = 1; i < rows; i++) {
    const distance = officeBaseline(type, point, i) - first;
    const before = Math.abs(distance - authored * i);
    const after = Math.abs(distance - advance * i);
    difference += after ** 2 - before ** 2;
    if (before - after > point * 1e-9) improved++;
    if (after - before > point * 1e-9) worsened++;
  }
  if (worsened && improved <= rows / 2) return type.lineHeight;
  return difference < -1e-9 * point * point ? fitted : type.lineHeight;
}

// The Office baseline correction is a translation for a fixed-size text box.
// Undo it when writing the native shape so repeated imports cannot accumulate it.
export function officeTextBox(box: Box, type: Typography, text: string, scale: number, wrap: Wrap, mode: "read" | "read-exact" | "write") {
  const writing = mode === "write";
  const font = renderedFont(type.font);
  // Smaller runs share the base font's baseline within a single label.
  // Across rows their different line boxes make the last marker unreliable.
  const mixedSize = type.runs?.some(mark => mark.size && mark.size !== type.size);
  // The baseline probe sits on the final visual row. Keep soft breaks in
  // the measured string so nested list continuations retain their indent.
  const explicitRows = visualLines(text).split("\n").length;
  const sharedMetrics = !(mixedSize && explicitRows > 1) &&
    (font === "Carlito" || font === "Calibri") &&
    !type.runs?.some(mark => (mark.size && mark.size > type.size) || (mark.font && renderedFont(mark.font) !== font));
  if (writing && !sharedMetrics) return box;
  const natural = naturalTextSize(text, type, sharedMetrics);
  if (mixedSize && natural.width > box.width && wrap !== "none") natural.baseline = undefined;
  const lines = sharedMetrics ? explicitRows : 1;
  const point = 12700 * scale;
  const emoji = sharedMetrics && !mixedSize && lines === 1 && emojiPresentation.test(text);
  const area = placeTextBox(box, type, { ...natural, lines, emoji }, wrap, point, (width, fragments) =>
    measureTextHeight(text, width, type, fragments), mode === "read-exact");
  // Exact point spacing and mixed-size runs keep their authored line height.
  if (mode === "read" && !mixedSize && natural.baseline !== undefined && type.vertical === "top" && natural.width > area.width) {
    const row = natural.height / lines;
    const rows = Math.max(lines, Math.round(measureTextHeight(text, area.width, type) / row));
    const fitted = fittedLineHeight(type, point, rows);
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
    : measured > area.width || natural.emoji ? officeBaseline(type, point, 0, natural.emoji && !multiline)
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
