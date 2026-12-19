// Keep inherited presentation values in SVG units until the shape is painted.
export const defaults = {
  fill: "#000000", stroke: "none", width: 1, cap: "butt", join: "miter", miter: 4,
  opacity: 1, fillAlpha: 1, strokeAlpha: 1, pattern: [] as number[], offset: 0,
};

export function lengthValue(value: string) {
  return Number(value.trim().replace(/px$/i, ""));
}

function opacity(value: string) {
  const alpha = value.endsWith("%") ? Number(value.slice(0, -1)) / 100 : Number(value);
  return Math.max(0, Math.min(1, alpha));
}

// Presentation attributes and inline declarations share the same allowlist.
// Never insert a stylesheet from an imported picture into the document.
export function applyPaint(paint: typeof defaults, key: string, value: string) {
  value = value.trim().toLowerCase();
  if (!value) return false;
  switch (key) {
    case "fill": paint.fill = value; break;
    case "stroke": paint.stroke = value; break;
    case "opacity": paint.opacity = opacity(value); break;
    case "fill-opacity": paint.fillAlpha = opacity(value); break;
    case "stroke-opacity": paint.strokeAlpha = opacity(value); break;
    case "stroke-width": paint.width = lengthValue(value); break;
    case "stroke-linecap": paint.cap = value; break;
    case "stroke-linejoin": paint.join = value; break;
    case "stroke-miterlimit": paint.miter = Number(value); break;
    case "stroke-dasharray": {
      const lengths = value === "none" ? [] : value.split(/\s*,\s*|\s+/).map(lengthValue);
      if (lengths.some(n => n < 0 || !Number.isFinite(n))) return false;
      paint.pattern = lengths.some(n => n > 0) ? lengths : [];
      break;
    }
    case "stroke-dashoffset": paint.offset = lengthValue(value); break;
    case "fill-rule": return value === "nonzero";
    default: return false;
  }
  return true;
}
