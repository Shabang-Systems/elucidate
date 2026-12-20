import { textTracking, textWeight, defaultType, type ObjectStyle, type TextRun, type Typography } from "./style";
import { hasFormat, toggleFormat, type TextFormat } from "./text-format";

export type Marks = Omit<TextRun, "start" | "end">;
const formats: TextFormat[] = ["bold", "italic", "underline", "strikethrough", "kerning"];

const attributes = [...formats, "casing", "fill", "stroke", "strokeWidth", "letterSpacing", "fontWeight", "fontWidth", "size", "font"] as const;

export function runType(base: Typography, marks: Marks): Typography {
  let type = marks.font || marks.size || marks.casing || marks.letterSpacing !== undefined ? {
    ...base, letterSpacing: marks.letterSpacing ?? base.letterSpacing,
    casing: marks.casing ?? base.casing, font: marks.font ?? base.font, size: marks.size ?? base.size,
  } : base;
  for (const key of formats) {
    const value = marks[key];
    if (value !== undefined) type = { ...type, ...toggleFormat(type, key, value) };
  }
  if (marks.fontWeight !== undefined || marks.fontWidth !== undefined) {
    type = { ...type, fontWeight: marks.fontWeight ?? type.fontWeight, fontWidth: marks.fontWidth ?? type.fontWidth };
  }
  return type;
}

// A measured span can start inside a longer style run after a hard break.
export function runPaint(style: ObjectStyle, offset?: number, marker = false) {
  const base = style.typography ?? defaultType;
  const marks = offset === undefined ? undefined : base.runs?.find(r => r.start <= offset && offset < r.end);
  const fill = marks?.fill ?? style.fill;
  // A list marker follows the opening color but keeps its own metrics and stroke.
  if (marker) return { fill, stroke: style.stroke, strokeWidth: style.strokeWidth, type: base };
  return {
    fill,
    stroke: marks?.stroke ?? style.stroke,
    strokeWidth: marks?.strokeWidth ?? style.strokeWidth,
    type: marks ? runType(base, marks) : base,
  };
}

// Include unstyled gaps so a selection can cross any number of style boundaries.
export function textParts(runs: TextRun[] = [], start: number, end: number) {
  const parts: TextRun[] = [];
  let cursor = start;
  for (const run of runs) {
    if (run.start >= end) break;
    if (run.end <= cursor) continue;
    if (run.start > cursor) parts.push({ start: cursor, end: run.start });
    parts.push({ ...run, start: Math.max(cursor, run.start), end: Math.min(run.end, end) });
    cursor = Math.min(run.end, end);
  }
  if (cursor < end) parts.push({ start: cursor, end });
  return parts;
}

// Compare displayed marks. Explicit defaults and a split in an otherwise
// identical run should not give stationary letters their own timing slots.
function resolvedMarks(style: ObjectStyle, run: TextRun): Marks {
  const type = style.typography ?? defaultType;
  const marks: Marks = {
    font: type.font, size: type.size, fontWeight: textWeight(type), fontWidth: type.fontWidth ?? 100, letterSpacing: textTracking(type), casing: type.casing,
    fill: style.fill, stroke: style.stroke, strokeWidth: style.strokeWidth,
  };
  for (const key of formats) marks[key] = hasFormat(type, key);
  return { ...marks, ...run };
}

export function changedRunSpans(before: ObjectStyle, patch: Partial<ObjectStyle>, length: number) {
  const after = { ...before, ...patch, typography: { ...(before.typography ?? defaultType), ...patch.typography } };
  const prior = textParts(before.typography?.runs, 0, length);
  const spans: { start: number; end: number }[] = [];
  let i = 0;
  for (const run of textParts(after.typography.runs, 0, length)) {
    const target = resolvedMarks(after, run);
    for (let start = run.start; start < run.end;) {
      while (prior[i].end <= start) i++;
      const end = Math.min(run.end, prior[i].end);
      const source = resolvedMarks(before, prior[i]);
      if (attributes.some(key => source[key] !== target[key])) {
        const last = spans[spans.length - 1];
        if (last?.end === start) last.end = end;
        else spans.push({ start, end });
      }
      start = end;
    }
  }
  return spans;
}

export function selectionType(base: Typography, runs: TextRun[], start: number, end: number) {
  const parts = textParts(runs, start, end);
  const types = parts.map(part => runType(base, part));
  return formats.reduce((type, key) => {
    const on = types.every(part => hasFormat(part, key));
    return on === hasFormat(type, key) ? type : { ...type, ...toggleFormat(type, key, on) };
  }, types[0] ?? base);
}

// Both typing and formatting replace one interval. Split touching runs and
// coalesce adjacent equal overrides, keeping the stored outline sparse.
export function replaceRuns(runs: TextRun[], start: number, end: number, length: number, insert: TextRun[]) {
  const result: TextRun[] = [];
  const delta = length - (end - start);
  const append = (part: TextRun) => {
    if (part.end <= part.start || !attributes.some(k => part[k] !== undefined)) return;
    const last = result[result.length - 1];
    if (last?.end === part.start && attributes.every(k => last[k] === part[k])) last.end = part.end;
    else result.push({ ...part });
  };
  for (const run of runs) if (run.start < start) append({ ...run, end: Math.min(run.end, start) });
  insert.forEach(append);
  for (const run of runs) if (run.end > end) append({ ...run, start: Math.max(end, run.start) + delta, end: run.end + delta });
  return result;
}
