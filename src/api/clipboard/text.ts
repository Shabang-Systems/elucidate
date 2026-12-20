import { textTracking, type ObjectStyle, type TextRun, type Typography } from "../style";
import { hasFormat } from "../text-format";
import { runType, textParts } from "../text-runs";

// Resolve inherited marks before leaving the source box. Explicit false values
// matter when regular text is pasted into a bold or underlined paragraph.
export function richText(text: string, type: Typography, paint: ObjectStyle, start = 0, end = text.length) {
  const container = document.createElement("span");
  container.style.whiteSpace = "pre-wrap";
  for (const part of textParts(type.runs, start, end)) {
    const face = runType(type, part);
    const span = document.createElement("span");
    span.dataset.font = face.font;
    span.dataset.fill = part.fill ?? paint.fill;
    span.dataset.stroke = part.stroke ?? paint.stroke;
    span.dataset.strokeWidth = String(part.strokeWidth ?? paint.strokeWidth);
    span.style.webkitTextStroke = span.dataset.strokeWidth + "px " + span.dataset.stroke;
    span.style.textTransform = face.casing === "small-caps" || face.casing === "normal" ? "none" : face.casing;
    span.style.letterSpacing = textTracking(face) + "px";
    span.style.fontKerning = face.kerning === false ? "none" : "normal";
    span.style.fontVariantCaps = face.casing === "small-caps" ? "small-caps" : "normal";
    span.style.fontFamily = face.font;
    span.style.color = span.dataset.fill;
    span.style.fontSize = face.size + "px";
    span.style.fontWeight = face.fontWeight === undefined ? (hasFormat(face,"bold") ? "bold" : "normal") : String(face.fontWeight);
    if (face.fontWidth !== undefined) {
      span.dataset.fontWidth = String(face.fontWidth);
      span.style.fontStretch = face.fontWidth + "%";
    }
    span.style.fontStyle = hasFormat(face,"italic") ? "italic" : "normal";
    span.style.textDecorationLine = [face.underline && "underline", face.strikethrough && "line-through"].filter(Boolean).join(" ") || "none";
    span.textContent = text.slice(part.start,part.end);
    container.append(span);
  }
  return container.outerHTML;
}

// Read only recognized marks from an inert template. Never mount clipboard HTML.
export function pastedRuns(html: string, text: string, offset: number) {
  if (!html.includes("data-font=")) return;
  const template = document.createElement("template");
  template.innerHTML = html;
  const runs: TextRun[] = [];
  let cursor = 0;
  for (const span of template.content.querySelectorAll<HTMLElement>("span[data-font][data-fill]")) {
    const { font, fill, stroke } = span.dataset;
    const strokeWidth = span.dataset.strokeWidth === undefined ? undefined : Number(span.dataset.strokeWidth);
    if (stroke !== undefined && !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(stroke)) return;
    if (strokeWidth !== undefined && !(strokeWidth >= 0 && strokeWidth <= 100)) return;
    const value = span.textContent ?? "";
    const style = span.style;
    const weight = Number(style.fontWeight);
    const width = Number(span.dataset.fontWidth);
    const spacing = style.letterSpacing.endsWith("px") ? parseFloat(style.letterSpacing) : undefined;
    const size = Number(style.fontSize.replace(/px$/, ""));
    if (!font?.trim() || /[\x00-\x1f\x7f-\x9f]/.test(font) || new TextEncoder().encode(font).length > 1024 ||
        !fill || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(fill) || !(size >= 1 && size <= 1024) ||
        !value || !text.startsWith(value,cursor)) return;
    runs.push({ start: offset + cursor, end: offset + cursor + value.length, font, fill, size,
      ...(stroke && { stroke }), ...(strokeWidth !== undefined && { strokeWidth }),
      casing: style.fontVariantCaps === "small-caps" ? "small-caps" :
        style.textTransform === "uppercase" || style.textTransform === "lowercase" ? style.textTransform : "normal",
      ...(spacing !== undefined && Math.abs(spacing) <= 1024 && { letterSpacing: spacing }),
      ...(style.fontKerning && { kerning: style.fontKerning !== "none" }),
      ...(weight >= 1 && weight <= 1000 && { fontWeight: weight }),
      ...(width >= 50 && width <= 200 && { fontWidth: width }),
      bold: style.fontWeight === "bold" || weight >= 700,
      italic: style.fontStyle === "italic", underline: style.textDecorationLine.includes("underline"),
      strikethrough: style.textDecorationLine.includes("line-through") });
    cursor += value.length;
  }
  return cursor === text.length && runs.length ? runs : undefined;
}
