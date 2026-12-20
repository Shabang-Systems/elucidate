import type { Typography } from "./style";

export type TextFormat = "bold" | "italic" | "underline" | "strikethrough" | "kerning";

// A text presentation selector keeps the ordinary text baseline.
export const emojiPresentation = /\p{Emoji_Presentation}(?!\uFE0E)|\p{Emoji}\uFE0F/u;

// Resolve case after slicing each run. One source character can display as several letters.
export function displayCase(text: string, casing: Typography["casing"]) {
  return casing === "uppercase" ? text.toUpperCase() : casing === "lowercase" ? text.toLowerCase() : text;
}

export function hasFormat(type: Typography, format: TextFormat) {
  if (format === "bold" && type.fontWeight !== undefined) return type.fontWeight >= 700;
  if (format === "bold" || format === "italic") return type.face === format || type.face === "boldItalic";
  return format === "kerning" ? type.kerning !== false : !!type[format];
}

// Face is a single picker value. Toggle either axis without losing the other.
export function toggleFormat(type: Typography, format: TextFormat, on: boolean): Partial<Typography> {
  if (format !== "bold" && format !== "italic") return { [format]: on };
  const bold = format === "bold" ? on : hasFormat(type, "bold");
  const italic = format === "italic" ? on : hasFormat(type, "italic");
  return { ...(format === "bold" && type.fontWeight !== undefined && { fontWeight: on ? 700 : 400 }),
    face: bold ? (italic ? "boldItalic" : "bold") : (italic ? "italic" : "regular") };
}

// A whole-box action replaces only its own overrides, preserving other emphasis.
export function clearOverrides(type: Typography, ...keys: (TextFormat | "casing" | "fill" | "stroke" | "strokeWidth" | "size" | "letterSpacing" | "fontWeight" | "fontWidth" | "font")[]) {
  if (keys.includes("bold")) keys.push("fontWeight");
  if (!type.runs?.some(run => keys.some(key => run[key] !== undefined))) return {};
  const runs = type.runs.flatMap(run => {
    const next = { ...run };
    for (const key of keys) delete next[key];
    return Object.keys(next).length > 2 ? [next] : [];
  });
  return { runs };
}
