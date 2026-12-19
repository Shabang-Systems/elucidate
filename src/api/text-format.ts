import type { Typography } from "./style";

export type TextFormat = "bold" | "italic" | "underline" | "strikethrough" | "kerning";

export function hasFormat(type: Typography, format: TextFormat) {
  if (format === "bold" || format === "italic") return type.face === format || type.face === "boldItalic";
  return format === "kerning" ? type.kerning !== false : !!type[format];
}

// Face is a single picker value. Toggle either axis without losing the other.
export function toggleFormat(type: Typography, format: TextFormat, on: boolean): Partial<Typography> {
  if (format !== "bold" && format !== "italic") return { [format]: on };
  const bold = format === "bold" ? on : hasFormat(type, "bold");
  const italic = format === "italic" ? on : hasFormat(type, "italic");
  return { face: bold ? (italic ? "boldItalic" : "bold") : (italic ? "italic" : "regular") };
}

// A whole-box action replaces only its own overrides, preserving other emphasis.
export function clearOverrides(type: Typography, ...keys: (TextFormat | "casing" | "fill" | "stroke" | "strokeWidth" | "size" | "letterSpacing" | "font")[]) {
  if (!type.runs?.some(run => keys.some(key => run[key] !== undefined))) return {};
  const runs = type.runs.flatMap(run => {
    const next = { ...run };
    for (const key of keys) delete next[key];
    return Object.keys(next).length > 2 ? [next] : [];
  });
  return { runs };
}
