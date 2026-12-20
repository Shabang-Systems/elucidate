import { clipShape, fillShape } from "../media/pdf-intersection";
import type { PdfClip } from "../media/pdf-clip";
import { naturalTextSize } from "../../components/text-metrics";
import { portableFont } from "../media/font-family";
import type { Artwork } from "../media/pdf";
import type { Pose } from "../animation";
import type { Box, Point } from "../scene";
import { defaultText, defaultType, type TextRun, type Typography } from "../style";
import { rotatedOffset } from "./placement";
import { lengthValue, svgColor, svgPaint, type defaults } from "./svg-style";

type Span = { start: number; end: number; paint: typeof defaults };
export type SvgLine = { text: string; runs: Span[]; point: Point; paint: typeof defaults };

function coordinate(node: Element, key: string, paint: typeof defaults, fallback = 0) {
  const value = node.getAttribute(key)?.trim();
  if (value == null) return fallback;
  if (value.endsWith("em")) return Number(value.slice(0, -2)) * paint.fontSize;
  return lengthValue(value, key.endsWith("x") ? paint.viewport.x : paint.viewport.y);
}

// Collapse ordinary SVG whitespace across span boundaries, preserving nonbreaking spaces.
// Positioned spans start independent drawing chunks and cannot share this line box.
export function readSvgRuns(node: Element, paint: typeof defaults, lines: SvgLine[],
  budget: { active: Set<Element>; characters: number; remaining: number }, depth = 0): boolean {
  const previous = lines[lines.length - 1];
  if (!depth || node.hasAttribute("x") || node.hasAttribute("y")) {
    // A y-only reset after text depends on the previous glyph advance.
    if (previous?.text && !node.hasAttribute("x")) return false;
    const x = coordinate(node, "x", paint, previous?.point.x) + coordinate(node, "dx", paint);
    const y = coordinate(node, "y", paint, previous?.point.y) + coordinate(node, "dy", paint);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    lines.push({ point: {x,y}, paint, text:"", runs:[] });
  } else if (node.hasAttribute("dx") || node.hasAttribute("dy")) return false;
  for (const child of node.childNodes) {
    if (child.nodeType === 8) continue;
    if (child.nodeType === 3 || child.nodeType === 4) {
      const source = child.nodeValue ?? "";
      if ((budget.characters -= source.length) < 0) return false;
      const line = lines[lines.length - 1];
      const start = line.text.length;
      const part = source.replace(/[ \t\r\n]+/g, " ");
      line.text += !start || line.text.endsWith(" ") ? part.replace(/^ /, "") : part;
      if (line.paint !== paint && line.text.length > start) {
        line.runs.push({ start, end: line.text.length, paint });
      }
      continue;
    }
    const span = child as Element;
    if (span.localName !== "tspan" || depth >= 32 || --budget.remaining < 0) return false;
    const style = svgPaint(span, paint, budget);
    if (!style || style.opacity !== 1 ||
        !readSvgRuns(span, style, lines, budget, depth + 1)) return false;
  }
  return true;
}

// Text and inline runs share the same stroke limits and slide-unit scale.
function textOutline(paint: typeof defaults, scale: number) {
  if (paint.stroke === "none" || paint.width === 0) return { stroke: defaultText.stroke, strokeWidth: 0 };
  const strokeWidth = paint.width * scale;
  if (!(strokeWidth > 0 && strokeWidth <= 100) || paint.pattern.length ||
      paint.join !== "miter" || paint.miter !== 4) return;
  const stroke = svgColor(paint.stroke, paint.strokeAlpha, paint.color);
  if (stroke) return { stroke, strokeWidth };
}

// SVG positions a baseline anchor. The editor rotates a line box about its center.
export function svgText(text: string, point: Point, matrix: DOMMatrix, box: Box, paint: typeof defaults,
  spans: Span[], clips: PdfClip[] = [], measure = naturalTextSize): (Artwork & Pick<Pose, "stretch">) | undefined {
  const a = matrix.a * box.width, b = matrix.b * box.height;
  const c = matrix.c * box.width, d = matrix.d * box.height;
  // Size type along the vertical axis. The horizontal content scale acts
  // after layout, keeping glyphs, span spacing and strokes in proportion.
  const horizontal = Math.hypot(a,b), scale = Math.hypot(c,d), size = paint.fontSize * scale;
  const ratio = horizontal / scale;
  const reflected = a*d < b*c;
  if (!(size >= 1 && size <= 1024 && ratio >= .0001 && ratio <= 100) ||
      Math.abs(a*c + b*d) > horizontal * scale * 1e-5) return;
  const sx = Math.abs(ratio - 1) < 1e-9 ? 1 : ratio;
  const fill = svgColor(paint.fill, paint.fillAlpha, paint.color);
  const outline = textOutline(paint, scale);
  if (!fill || !outline) return;
  let padding = outline.strokeWidth / 2;
  const typography: Typography = {
    ...defaultType, font: portableFont(paint.family, paint.fonts), size, vertical: "top",
    face: paint.bold ? paint.italic ? "boldItalic" : "bold" : paint.italic ? "italic" : "regular",
    align: paint.anchor === "middle" ? "center" : paint.anchor === "end" ? "right" : "left",
    underline: paint.underline, strikethrough: paint.strikethrough, letterSpacing: paint.spacing * scale,
  };
  if (reflected) typography.mirror = [false, true];
  const runs: TextRun[] = [];
  for (const { start, end, paint: span } of spans) {
    if (start >= text.length) continue;
    if (span.anchor !== paint.anchor) return;
    const ink = svgColor(span.fill, span.fillAlpha, span.color);
    const em = span.fontSize * scale;
    if (!ink || !(em >= 1 && em <= 1024)) return;
    const run: TextRun = { start, end: Math.min(end, text.length) };
    if (ink !== fill) run.fill = ink;
    const edge = textOutline(span, scale);
    if (!edge) return;
    if (edge.strokeWidth && edge.stroke !== outline.stroke) run.stroke = edge.stroke;
    if (edge.strokeWidth !== outline.strokeWidth) run.strokeWidth = edge.strokeWidth;
    padding = Math.max(padding, edge.strokeWidth / 2);
    if (span.spacing !== paint.spacing) run.letterSpacing = span.spacing * scale;
    if (em !== size) run.size = em;
    if (span.family !== paint.family) run.font = portableFont(span.family, span.fonts);
    if (span.bold !== paint.bold) run.bold = span.bold;
    if (span.italic !== paint.italic) run.italic = span.italic;
    if (span.underline !== paint.underline) run.underline = span.underline;
    if (span.strikethrough !== paint.strikethrough) run.strikethrough = span.strikethrough;
    if (Object.keys(run).length > 2) runs.push(run);
  }
  if (runs.length) typography.runs = runs;
  const metrics = measure(text, typography, true);
  if (!metrics.width || metrics.baseline === undefined) return;
  const width = (Math.ceil(metrics.width) + 2) * sx, height = Math.ceil(metrics.height);
  const rotation = Math.atan2(b,a) * 180 / Math.PI;
  const anchor = paint.anchor === "middle" ? .5 : paint.anchor === "end" ? 1 : 0;
  // Unrotated HTML line boxes snap their baseline to a whole pixel.
  const baseline = rotation ? metrics.baseline : Math.round(metrics.baseline);
  const offset = rotatedOffset({ x: width * (.5 - anchor), y: (height/2 - baseline) * (reflected ? -1 : 1) }, rotation);
  const origin = matrix.transformPoint(point);
  const x = box.width * origin.x + offset.x, y = box.height * origin.y + offset.y;
  const halfWidth = width/2 + padding*sx, halfHeight = height/2 + padding;
  const dx = (halfWidth * Math.abs(a) + halfHeight * Math.abs(b)) / horizontal;
  const dy = (halfWidth * Math.abs(b) + halfHeight * Math.abs(a)) / horizontal;
  if (!(x >= dx && y >= dy && x+dx <= box.width && y+dy <= box.height)) return;
  // Keep complete labels editable. A partially cut glyph needs the source renderer.
  if (clips.length) {
    const corners = [[x-dx,y-dy], [x+dx,y-dy], [x+dx,y+dy], [x-dx,y+dy]]
      .map(([u,v])=>({x:u/box.width, y:v/box.height}));
    const label = fillShape([corners], false);
    if (clips.some(clip => !label.subtract(clipShape(clip)).isEmpty())) return;
  }
  return { x: box.x + x - width/2, y: box.y + y - height/2, width, height, rotation,
    ...(sx !== 1 && { stretch: [sx, 1] as [number, number] }),
    content: { kind:"text", text }, style: { ...defaultText, fill, ...outline, typography } };
}
