import { displayCase } from "../text-format";
import { runType, textParts } from "../text-runs";
import { renderedFont } from "../media/font-family";
import type { Typography } from "../style";

const advances = new Map<Typography["face"], Map<string, number>>();

// Office rounds individual advances to eighths of a point. For Carlito,
// distribute the accumulated difference as ordinary editable tracking.
// Measure at the font's units per em so small sizes retain fractional widths.
export function officeTrackingDelta(type: Typography, text: string, scale: number, cache = advances) {
  if (renderedFont(type.font) !== "Carlito" || !text || scale <= 0 ||
      type.runs?.some(run => run.letterSpacing !== undefined || (run.font && renderedFont(run.font) !== "Carlito"))) return 0;
  const grid = 12700 * scale / 8;
  let total = 0, count = 0;
  for (const part of textParts(type.runs, 0, text.length)) {
    const { face, size, casing } = runType(type, part);
    let widths = cache.get(face);
    let context: CanvasRenderingContext2D | null = null;
    for (const char of displayCase(text.slice(part.start, part.end), casing)) {
      // Skip control characters, combining marks and scripts that may need a
      // different fallback or contextual shaping.
      if (!/[\x20-\x7e\u00a0-\u00ff\u2010-\u2027]/u.test(char)) continue;
      let units = widths?.get(char);
      if (units === undefined) {
        if (!context) {
          if (typeof document === "undefined") return 0;
          context = document.createElement("canvas").getContext("2d");
          if (!context) return 0;
          const italic = face === "italic" || face === "boldItalic";
          const bold = face === "bold" || face === "boldItalic";
          context.font = (italic ? "italic " : "") + (bold ? "bold " : "") + "2048px Carlito";
        }
        units = context.measureText(char).width;
        if (!widths) cache.set(face, widths = new Map());
        widths.set(char, units);
      }
      const width = units * size / 2048;
      total += Math.round(width / grid + 1e-9) * grid - width;
      count++;
    }
  }
  return count ? total / count : 0;
}
