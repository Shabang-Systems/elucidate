import { naturalTextSize } from "../../components/text-metrics";
import { portableFont } from "../media/font-family";
import type { Artwork } from "../media/pdf";
import type { Box, Point } from "../scene";
import { defaultText, defaultType, type Typography } from "../style";
import { rotatedOffset } from "./placement";
import { svgColor, type defaults } from "./svg-style";

// SVG positions a baseline anchor. The editor rotates a line box about its center.
export function svgText(text: string, point: Point, matrix: DOMMatrix, box: Box, paint: typeof defaults,
  measure = naturalTextSize): Artwork | undefined {
  const a = matrix.a * box.width, b = matrix.b * box.height;
  const c = matrix.c * box.width, d = matrix.d * box.height;
  const scale = Math.hypot(a,b), size = paint.fontSize * scale;
  if (!(size >= 1 && size <= 1024) || Math.hypot(a-d,b+c) > scale * 1e-5) return;
  const fill = svgColor(paint.fill, paint.fillAlpha, paint.color);
  if (!fill || paint.stroke !== "none") return;
  const typography: Typography = {
    ...defaultType, font: portableFont(paint.family), size, vertical: "top",
    face: paint.bold ? paint.italic ? "boldItalic" : "bold" : paint.italic ? "italic" : "regular",
    align: paint.anchor === "middle" ? "center" : paint.anchor === "end" ? "right" : "left",
    letterSpacing: paint.spacing * scale,
  };
  const metrics = measure(text, typography, true);
  if (!metrics.width || metrics.baseline === undefined) return;
  const width = Math.ceil(metrics.width) + 2, height = Math.ceil(metrics.height);
  const rotation = Math.atan2(b,a) * 180 / Math.PI;
  const anchor = paint.anchor === "middle" ? .5 : paint.anchor === "end" ? 1 : 0;
  // Unrotated HTML line boxes snap their baseline to a whole pixel.
  const baseline = rotation ? metrics.baseline : Math.round(metrics.baseline);
  const offset = rotatedOffset({ x: width * (.5 - anchor), y: height/2 - baseline }, rotation);
  const origin = matrix.transformPoint(point);
  const x = box.width * origin.x + offset.x, y = box.height * origin.y + offset.y;
  const dx = (width * Math.abs(a) + height * Math.abs(b)) / (2 * scale);
  const dy = (width * Math.abs(b) + height * Math.abs(a)) / (2 * scale);
  if (!(x >= dx && y >= dy && x+dx <= box.width && y+dy <= box.height)) return;
  return { x: box.x + x - width/2, y: box.y + y - height/2, width, height, rotation,
    content: { kind:"text", text }, style: { ...defaultText, fill, typography } };
}
