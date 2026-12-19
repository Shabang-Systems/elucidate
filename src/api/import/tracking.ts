import { renderedFont } from "../media/font-family";
import type { Typography } from "../style";

const advances = new Map<Typography["face"], Map<string, number>>();

// Office rounds individual advances to eighths of a point. For Carlito,
// distribute the accumulated difference as ordinary editable tracking.
// Measure at the font's units per em so small sizes retain fractional widths.
export function officeTrackingDelta(type: Typography, text: string, scale: number, widths = advances.get(type.face)) {
  if (renderedFont(type.font) !== "Carlito" || !text || scale <= 0 ||
      type.runs?.some(run => run.font || run.size || run.letterSpacing !== undefined)) return 0;
  let context: CanvasRenderingContext2D | null = null;
  const grid = 12700 * scale / 8;
  let total = 0, count = 0;
  for (const char of text) {
    // Skip control characters, combining marks and scripts that may need a
    // different fallback or contextual shaping.
    if (!/[\x20-\x7e\u00a0-\u00ff\u2010-\u2027]/u.test(char)) continue;
    let units = widths?.get(char);
    if (units === undefined) {
      if (!context) {
        if (typeof document === "undefined") return 0;
        context = document.createElement("canvas").getContext("2d");
        if (!context) return 0;
        const italic = type.face === "italic" || type.face === "boldItalic";
        const bold = type.face === "bold" || type.face === "boldItalic";
        context.font = (italic ? "italic " : "") + (bold ? "bold " : "") + "2048px Carlito";
      }
      units = context.measureText(char).width;
      if (!widths) advances.set(type.face, widths = new Map());
      widths.set(char, units);
    }
    const width = units * type.size / 2048;
    total += Math.round(width / grid + 1e-9) * grid - width;
    count++;
  }
  return count ? total / count : 0;
}
