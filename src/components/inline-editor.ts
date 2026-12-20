import { visualLines } from "../api/list";
import { hasFormat, type TextFormat } from "../api/text-format";
import { replaceRuns, runType, selectionType, textParts, type Marks } from "../api/text-runs";
import type { TextRun, Typography } from "../api/style";
import { renderRuns } from "./text-metrics";

export type TextPaint = Pick<Marks, "fill" | "stroke" | "strokeWidth" | "letterSpacing">;
export type InlineStyle = TextPaint & Pick<Marks, "font" | "size" | "fontWeight" | "fontWidth" | "bold" | "italic">;
export type PaintRange = { id: string; start: number; end: number; parts: TextRun[] };
export type InlineFormat = TextFormat | { casing: Typography["casing"] } |
  { range: PaintRange; paint: InlineStyle; preview: boolean };

export function formatSelection(id: string, format: InlineFormat) {
  const field = document.querySelector<HTMLElement>(`[contenteditable=true][data-object="${CSS.escape(id)}"]`);
  return !!field && !field.dispatchEvent(new CustomEvent("elucidate:format", { detail: format, cancelable: true }));
}

export function readSelection(field: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!field.contains(range.commonAncestorContainer)) return;
  const prefix = document.createRange();
  prefix.selectNodeContents(field);
  prefix.setEnd(range.startContainer, range.startOffset);
  const start = prefix.toString().length;
  return { start, end: start + range.toString().length };
}

export function writeSelection(field: HTMLElement, start: number, end = start) {
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  range.selectNodeContents(field);
  range.collapse(false);
  let offset = 0, found = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = offset + node.textContent!.length;
    if (!found && start <= next) {
      range.setStart(node, start - offset);
      found = true;
    }
    if (end <= next) {
      range.setEnd(node, end - offset);
      break;
    }
    offset = next;
  }
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export class InlineDraft {
  private typing?: { offset: number; marks: Marks };
  constructor(public text: string, public runs: TextRun[]) {}

  private marks(offset: number): Marks {
    if (this.typing?.offset === offset) return this.typing.marks;
    const pos = Math.max(0, offset - 1);
    return this.runs.find(run => run.start <= pos && pos < run.end) ?? {};
  }

  announce(field: HTMLElement, type: Typography) {
    const range = readSelection(field);
    if (!range) return;
    const { start, end } = range;
    if (start !== end || start !== this.typing?.offset) this.typing = undefined;
    const detail = start === end ? runType(type, this.marks(start)) : selectionType(type, this.runs, start, end);
    document.dispatchEvent(new CustomEvent("elucidate:text-format", { detail }));
    field.dispatchEvent(new CustomEvent("elucidate:text-paint", { bubbles: true,
      detail: { id: field.dataset.object, start, end, parts: textParts(this.runs, start, end) } }));
  }

  format(field: HTMLElement, type: Typography, command: InlineFormat) {
    // A color or width input can own focus while the draft keeps its selection.
    if (typeof command !== "string" && "range" in command) {
      const { start, end } = command.range;
      if (end > this.text.length || start >= end) return false;
      const parts = textParts(this.runs, start, end).map(part => ({ ...part, ...command.paint }));
      const runs = replaceRuns(this.runs, start, end, end - start, parts);
      if (!command.preview) this.runs = runs;
      renderRuns(field, this.text, { ...type, runs });
      if (!command.preview || field === document.activeElement) writeSelection(field, start, end);
      if (!command.preview) this.announce(field, type);
      return !command.preview;
    }
    const range = readSelection(field);
    if (!range) return false;
    const { start, end } = range;
    const marks = this.marks(start);
    const current = start === end ? runType(type, marks) : selectionType(type, this.runs, start, end);
    const key = typeof command === "string" ? command : "casing";
    const value = typeof command === "string" ? !hasFormat(current, command) : command.casing;
    if (start === end) {
      this.typing = { offset: start, marks: { ...marks, ...(key === "bold" && { fontWeight: undefined }), [key]: value } };
    } else {
      const inherited = key === "casing" ? type.casing : hasFormat(type, key);
      const parts = textParts(this.runs, start, end).map(part => {
        if (key === "bold") delete part.fontWeight;
        if (inherited !== value) return { ...part, [key]: value };
        delete part[key];
        return part;
      });
      this.runs = replaceRuns(this.runs, start, end, end - start, parts);
      this.paint(field, type, start, end);
    }
    this.announce(field, type);
    return start !== end;
  }

  replace(from: number, to: number, insert: string, runs?: TextRun[]) {
    const marks = to > from ? this.marks(from + 1) : this.marks(from);
    const end = from + insert.length;
    this.runs = replaceRuns(this.runs, from, to, insert.length, runs ?? [{ ...marks, start: from, end }]);
    this.typing = { offset: end, marks: runs?.[runs.length-1] ?? marks };
    this.text = this.text.slice(0, from) + insert + this.text.slice(to);
  }

  // Work from the post-input caret so repeated letters keep the correct formatting.
  reconcile(field: HTMLElement, type: Typography) {
    const value = field.textContent ?? "";
    const previous = visualLines(this.text);
    const caret = readSelection(field)?.end ?? value.length;
    let start = 0;
    while (start < caret && previous[start] === value[start]) start++;
    let suffix = 0;
    while (suffix < value.length - caret && suffix < this.text.length - start &&
      value[value.length - 1 - suffix] === previous[previous.length - 1 - suffix]) suffix++;
    this.replace(start, this.text.length - suffix, value.slice(start, value.length - suffix));
    this.paint(field, type, caret);
  }

  paint(field: HTMLElement, type: Typography, start: number, end = start) {
    renderRuns(field, this.text, { ...type, runs: this.runs });
    writeSelection(field, start, end);
  }
}
