import { segments } from "../api/morph/fragments";
import { emojiPresentation } from "../api/text-format";
import { markerType, softBreak, visualLines } from "../api/list";
import { localFace, renderedFont } from "../api/media/font-family";
import { fontStack } from "../api/media/document-fonts";
import { runType, textParts, type Marks } from "../api/text-runs";
import type { CSSProperties } from "react";
import { initialTextSize, type Scene } from "../api/scene";
import { textTracking, textWeight, type ObjectStyle, type TextRun, type Typography } from "../api/style";

export const textStyle = "whitespace-pre-wrap wrap-anywhere";
let probe: HTMLDivElement | undefined;

export function fontFace(t: Pick<Typography, "font" | "face" | "kerning" | "fontWeight" | "fontWidth"> & Partial<Pick<Typography, "casing">>, family = fontStack(t.font)): CSSProperties {
  const alias = localFace(t.font);
  return {
    textTransform: t.casing === "uppercase" || t.casing === "lowercase" ? t.casing : "none",
    fontVariantCaps: t.casing === "small-caps" ? "small-caps" : "normal",
    fontFamily: alias && family !== "inherit" ? fontStack(alias.family) : family,
    fontKerning: t.kerning === false ? "none" : "normal",
    fontStyle: t.face === "italic" || t.face === "boldItalic" ? "italic" : "normal",
    fontWeight: alias && t.fontWeight === undefined && textWeight(t) === 400 ? alias.weight : textWeight(t),
    fontStretch: t.fontWidth === undefined ? "normal" : t.fontWidth + "%",
    fontVariationSettings: t.fontWidth === undefined ? "normal" : '"wdth" ' + t.fontWidth,
  };
}

let measure: CanvasRenderingContext2D | undefined;
export function measureRun(type: Typography, text: string) {
  measure ??= document.createElement("canvas").getContext("2d")!;
  const { size } = type;
  const face = fontFace(type);
  measure.fontKerning = type.kerning === false ? "none" : "normal";
  measure.font = `${face.fontStyle} ${face.fontWeight} ${size}px ${face.fontFamily}`;
  return measure.measureText(text);
}

// Include the inherited tracking, including the space after the final digit.
export function measureMarkerWidth(type: Typography, marker: string) {
  return Math.max(0, measureRun(markerType(type), marker).width + textTracking(type) * marker.length);
}

// WebKit can composite translucent HTML inside an SVG foreignObject outside
// the canvas transform. Fade the ink without creating a new opacity layer.
export function textPaint(style: Pick<ObjectStyle, "fill" | "stroke" | "strokeWidth">, opacity = 1): CSSProperties {
  const ink = (color: string) => opacity >= 1 ? color :
    `color-mix(in srgb, ${color} ${Math.max(0, opacity) * 100}%, transparent)`;
  return { color: ink(style.fill), WebkitTextStroke: `${style.strokeWidth}px ${ink(style.stroke)}` };
}

export function textDecorationLine(t: Pick<Typography, "underline" | "strikethrough">) {
  return [t.underline && "underline", t.strikethrough && "line-through"].filter(Boolean).join(" ") || "none";
}

// Use the Calibri underline metrics for its metric-compatible substitute.
// The top edge and thickness are in ems, relative to the run baseline.
export const carlitoUnderline = { offset: 232 / 2048, thickness: 134 / 2048 };

// Carlito's inline box starts 1950 units above the baseline. Paint each
// rule on the run itself so it wraps and fades with its own glyphs. Browser
// decorations round up thickness and can leave gaps around descenders.
export function runDecoration(type: Typography): CSSProperties {
  if ((!type.strikethrough && !type.underline) || renderedFont(type.font) !== "Carlito") {
    return { textDecorationLine: textDecorationLine(type) };
  }
  const baseline = 1950 / 2048;
  const rules = [];
  if (type.underline) rules.push([baseline + carlitoUnderline.offset, carlitoUnderline.thickness]);
  if (type.strikethrough) rules.push([baseline - 512 / 2048, .0625]);
  return {
    textDecorationLine: "none",
    background: rules.map(([top, thickness]) =>
      `linear-gradient(currentColor,currentColor) 0 ${top}em / 100% ${thickness}em no-repeat`).join(","),
  };
}

function listGutter(type: Typography) {
  return type.bullet && type.bullet !== "none" ? type.size + (type.bulletGap ?? type.size / 2) : 0;
}

type VisualMarks = { indent?: number; emoji?: boolean };

// Split only the visual spans. Adding tabs to the string would shift the
// caret, rich text and animation spans after each continuation.
export function layoutRuns(text: string, type: Typography, offset = 0, depth = 0) {
  let parts: (TextRun & VisualMarks)[] = textParts(type.runs, offset, offset + text.length);
  // Carlito delegates emoji to the system face, whose ink sits below
  // the Latin baseline. Keep joined glyphs and their UTF-16 offsets intact.
  if (emojiPresentation.test(text) && typeof Intl.Segmenter === "function") {
    parts = parts.flatMap(part => {
      const value = text.slice(part.start - offset, part.end - offset);
      if (!emojiPresentation.test(value) || renderedFont(part.font ?? type.font) !== "Carlito") return [part];
      const pieces: (TextRun & VisualMarks)[] = [];
      let start = part.start;
      for (const { index, segment } of segments(value, "grapheme")) {
        if (!emojiPresentation.test(segment)) continue;
        const at = part.start + index;
        if (start < at) pieces.push({ ...part, start, end: at });
        start = at + segment.length;
        pieces.push({ ...part, start: at, end: start, emoji: true });
      }
      if (start < part.end) pieces.push({ ...part, start });
      return pieces;
    });
  }
  const gutter = listGutter(type);
  if (!gutter || !text.includes(softBreak)) return parts;
  const result: typeof parts = [];
  let piece = 0;
  for (const line of text.split("\n")) {
    const tabs = depth || line.match(/^\t*/)?.[0].length || 0;
    for (let at = line.indexOf(softBreak); tabs && at >= 0; at = line.indexOf(softBreak, at + 1)) {
      if (at + 1 === line.length || line[at + 1] === softBreak) continue;
      const start = offset + at + 1;
      while (parts[piece].end <= start) result.push(parts[piece++]);
      const part = parts[piece];
      if (part.start < start) result.push({ ...part, end: start });
      parts[piece] = { ...part, start, indent: tabs * gutter };
    }
    offset += line.length + 1;
  }
  return result.concat(parts.slice(piece));
}

export function runFont(type: Typography, marks: Marks & VisualMarks): CSSProperties {
  const face = runType(type, marks);
  // The box can prefer a particular embedded subset. Keep that order until
  // a selection explicitly chooses its own family.
  return { ...fontFace(face, marks.font ? fontStack(marks.font) : "inherit"),
    ...(marks.font && { fontSynthesis: "initial" }),
    ...(marks.emoji && { verticalAlign: ".12em" }),
    ...(marks.letterSpacing !== undefined && { letterSpacing: marks.letterSpacing + "px" }),
    ...(marks.indent && { marginLeft: marks.indent + "px" }),
    ...(marks.stroke && { WebkitTextStrokeColor: marks.stroke }),
    ...(marks.strokeWidth !== undefined && { WebkitTextStrokeWidth: marks.strokeWidth + "px" }),
    fontSize: marks.size ? marks.size + "px" : undefined, ...runDecoration(face) };
}

export function textLayout(t: Typography): CSSProperties {
  const gutter = listGutter(t);
  return {
    ...fontFace(t),
    textDecorationLine: textDecorationLine(t),
    // Keep the same slight Arial tracking in the editor, markers and sizing probes.
    letterSpacing: t.letterSpacing == null && t.font !== "Arial" ? "normal" : textTracking(t) + "px",
    paddingLeft: gutter + "px",
    tabSize: gutter ? gutter + "px" : "8",
    fontSize: `${t.size}px`,
    lineHeight: String(t.lineHeight / 100),
    textAlign: t.align,
  };
}

// Use text nodes for user content throughout editing, measurement and playback.
export function renderRuns(parent: HTMLElement, text: string, type: Typography, offset = 0) {
  const parts = layoutRuns(text, type, offset);
  text = visualLines(text);
  const nodes = parts.map(part => {
    const span = document.createElement("span");
    Object.assign(span.style, runFont(type, part));
    if (part.fill) span.style.color = part.fill;
    span.textContent = text.slice(part.start - offset, part.end - offset);
    return span;
  });
  parent.style.textDecorationLine = "none";
  parent.replaceChildren(...nodes);
  if (!text || text.endsWith("\n")) parent.append(document.createElement("br"));
  return nodes;
}

// DOM ranges locate glyphs, while animated text and PDF place line boxes.
// Lay out a sample of each face alongside the paragraph before reading either.
export function lineProbe(parent: HTMLElement, style?: CSSStyleDeclaration | CSSProperties) {
  const sample = document.createElement("div");
  if (style && "cssText" in style) sample.style.cssText = style.cssText;
  else if (style) Object.assign(sample.style, style);
  sample.style.position = "absolute";
  sample.style.top = "0";
  sample.style.whiteSpace = "pre";
  const mark = document.createElement("span");
  mark.style.display = "inline-block";
  const letter = document.createTextNode("M");
  sample.append(letter, mark);
  parent.append(sample);
  const range = new Range();
  range.selectNodeContents(letter);
  return () => ({
    // Raised ink still belongs to the surrounding line during a line morph.
    lift: sample.style.verticalAlign ? parseFloat(getComputedStyle(sample).verticalAlign) || 0 : 0,
    inset: range.getBoundingClientRect().top,
    baseline: mark.getBoundingClientRect().top,
    height: sample.getBoundingClientRect().height,
  });
}

// The browser has the actual system font and fallback glyphs. Preserve trailing
// spaces and the empty line after a final newline when measuring the draft.
export function naturalTextSize(text: string, type: Typography, withBaseline = false) {
  const span = document.createElement("span");
  span.className = "invisible pointer-events-none fixed top-0 left-0 w-max whitespace-pre";
  Object.assign(span.style, textLayout(type));
  renderRuns(span, text + "\u200b", type);
  const marker = withBaseline ? document.createElement("span") : undefined;
  if (marker) {
    marker.style.display = "inline-block";
    span.append(marker);
  }
  document.body.append(span);
  const { width, height, top } = span.getBoundingClientRect();
  const baseline = marker ? marker.getBoundingClientRect().top - top : undefined;
  span.remove();
  return { width, height, baseline };
}

export function measureAutoText(object: Scene["objects"][string], style: ObjectStyle) {
  const { content, frame } = object;
  if (!frame && content.kind === "text" && content.autoSize && style.typography) {
    return measureTextSize(content.text, style.typography);
  }
}

export function measureTextSize(text: string, type: Typography): [number, number] {
  const { width, height } = naturalTextSize(text, type);
  const w = Math.max(initialTextSize.width, Math.ceil(width) + 2);
  const h = Math.max(initialTextSize.height, Math.ceil(height));
  return type.transpose ? [h, w] : [w, h];
}

// Measure in world coordinates with the same line breaking as the editable field.
export function measureTextHeight(text: string, width: number, type: Typography, fragments?: number[]) {
  if (!probe) {
    probe = document.createElement("div");
    probe.className = `${textStyle} invisible pointer-events-none fixed top-0 left-0 h-0 resize-none overflow-hidden p-0`;
    probe.setAttribute("aria-hidden", "true");
    probe.tabIndex = -1;
  }
  Object.assign(probe.style, textLayout(type));
  probe.style.width = `${width}px`;
  const spans = renderRuns(probe, text, type);
  document.body.append(probe);
  const height = probe.scrollHeight;
  if (fragments) {
    for (const span of spans) for (const rect of span.getClientRects()) fragments.push(rect.width);
  }
  probe.remove();
  return height;
}
