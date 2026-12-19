import { defaultType, type ObjectStyle, type TextRun, type Typography } from "./style";
import { hasFormat, toggleFormat, type TextFormat } from "./text-format";

export type Marks = Omit<TextRun, "start" | "end">;
const formats: TextFormat[] = ["bold", "italic", "underline", "strikethrough", "kerning"];

const attributes = [...formats, "casing", "fill", "stroke", "strokeWidth", "size", "font"] as const;

export function runType(base: Typography, marks: Marks): Typography {
  let type = marks.font || marks.size || marks.casing ? {
    ...base, casing: marks.casing ?? base.casing, font: marks.font ?? base.font, size: marks.size ?? base.size,
  } : base;
  for (const key of formats) {
    const value = marks[key];
    if (value !== undefined) type = { ...type, ...toggleFormat(type, key, value) };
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

export function selectionType(base: Typography, runs: TextRun[], start: number, end: number) {
  const parts = textParts(runs, start, end);
  return formats.reduce((type, key) => ({
    ...type, ...toggleFormat(type, key, parts.every(part => part[key] ?? hasFormat(base, key))),
  }), { ...base, casing: parts[0]?.casing ?? base.casing, font: parts[0]?.font ?? base.font, size: parts[0]?.size ?? base.size });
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
