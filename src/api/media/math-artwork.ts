import type { Box } from "../scene";

// A rendering cache key only. The editable source always comes from Org or
// the active animation pose, including changes made outside the editor.
export function artworkStamp(source: string, fill: string) {
  const value = source + "\0" + fill;
  let stamp = 2166136261;
  for (let i = 0; i < value.length; i++) stamp = Math.imul(stamp ^ value.charCodeAt(i), 16777619);
  return stamp >>> 0;
}

export function artworkBox(frame: Box, text: Box, [left, top, right, bottom]: number[]): Box | undefined {
  // DrawingML's fillRect is relative to the full shape. Elucidate sizes
  // the editable math layer to the inset text area instead.
  const box = {
    x: (frame.x - text.x + frame.width * left) / text.width,
    y: (frame.y - text.y + frame.height * top) / text.height,
    width: frame.width * (1 - left - right) / text.width,
    height: frame.height * (1 - top - bottom) / text.height,
  };
  if (box.width > 0 && box.height > 0 && Object.values(box).every(n => Math.abs(n) <= 16)) return box;
}
