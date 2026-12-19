// Keep inherited presentation values in SVG units until the shape is painted.
export const defaults = {
  family: "Times New Roman", fontSize: 16, bold: false, italic: false, anchor: "start", spacing: 0,
  color: "#000000", fill: "#000000", stroke: "none", width: 1, cap: "butt", join: "miter", miter: 4,
  opacity: 1, fillAlpha: 1, strokeAlpha: 1, pattern: [] as number[], offset: 0,
};

export function lengthValue(value: string) {
  return Number(value.trim().replace(/px$/i, ""));
}

export function opacity(value: string) {
  value = value.trim();
  const alpha = value.endsWith("%") ? Number(value.slice(0, -1)) / 100 : Number(value);
  return Math.max(0, Math.min(1, alpha));
}

// Presentation attributes and inline declarations share the same allowlist.
// Never insert a stylesheet from an imported picture into the document.
export function applyPaint(paint: typeof defaults, key: string, value: string) {
  value = value.trim();
  if (key === "font-family") {
    const family = value.split(",")[0].trim().replace(/^(['"])(.+)\1$/, "$2");
    if (!family || /["'\\]/.test(family)) return false;
    paint.family = family === "sans-serif" ? "Arial" : family === "serif" ? "Times New Roman"
      : family === "monospace" ? "Courier New" : family;
    return true;
  }
  if (key !== "fill" || !/^url\(/i.test(value)) value = value.toLowerCase();
  if (!value) return false;
  switch (key) {
    case "font-size":
      paint.fontSize = lengthValue(value);
      return Number.isFinite(paint.fontSize) && paint.fontSize > 0;
    case "font-weight":
      paint.bold = value === "bold" || value === "700";
      return paint.bold || value === "normal" || value === "400";
    case "font-style":
      paint.italic = value === "italic";
      return paint.italic || value === "normal";
    case "letter-spacing":
      paint.spacing = value === "normal" ? 0 : lengthValue(value);
      return Number.isFinite(paint.spacing);
    case "text-anchor":
      paint.anchor = value;
      return ["start", "middle", "end"].includes(value);
    case "color": if (value !== "currentcolor" && value !== "inherit") paint.color = value; break;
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

let colors: CanvasRenderingContext2D | null | undefined;

export function svgColor(value: string, opacity: number, current: string, stop = false) {
  if (value === "currentcolor") value = current;
  if (!Number.isFinite(opacity)) return;
  if (value === "none" || value === "transparent" || (!opacity && !stop)) return "#00000000";
  if (value === "black" || value === "white") value = value === "black" ? "#000000" : "#FFFFFF";
  // Let the browser normalize literal sRGB colors without mounting imported markup.
  if (!value.startsWith("#") && typeof document !== "undefined" &&
      /^(?:[a-z]+|(?:rgba?|hsla?)\([0-9a-z.%+,:/\s-]+\))$/.test(value) && CSS.supports("color", value)) {
    colors ??= document.createElement("canvas").getContext("2d");
    if (!colors) return;
    colors.fillStyle = "#000000";
    colors.fillStyle = value;
    const normalized = colors.fillStyle;
    colors.fillStyle = "#ffffff";
    colors.fillStyle = value;
    if (colors.fillStyle !== normalized) return;
    const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([.\d]+)\)$/.exec(normalized);
    if (rgba) {
      opacity *= Number(rgba[4]);
      value = "#" + rgba.slice(1,4).map(n => Number(n).toString(16).padStart(2,"0")).join("");
    } else value = normalized;
  }
  if (!/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) return;
  const color = (value.length <= 5 ? value.replace(/[\da-f]/gi, "$&$&") : value).toUpperCase();
  const alpha = Math.round(opacity * parseInt(color.slice(7) || "FF", 16));
  // Transparent gradient stops still contribute RGB to the interpolation.
  if (!alpha && !stop) return "#00000000";
  return color.slice(0, 7) + (alpha === 255 ? "" : alpha.toString(16).padStart(2, "0").toUpperCase());
}
