import type { TextRun, Typography } from "./style";
import { hasFormat, toggleFormat, type TextFormat } from "./text-format";

export type Marks = Omit<TextRun, "start" | "end">;
const formats: TextFormat[] = ["bold", "italic", "underline", "strikethrough"];

const attributes = [...formats, "fill", "size"] as const;

export function runType(base: Typography, marks: Marks): Typography {
  let type = base;
  for (const key of formats) {
    const value = marks[key];
    if (value !== undefined) type = { ...type, ...toggleFormat(type, key, value) };
  }
  return type;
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
  }), base);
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
