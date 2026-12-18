// Office can cache a text run in the author's font even when playback
// substitutes another family. Only separate ink across a clear row or column.
export type MathLabel = { text: string; font: string; size: number; fill: string; above: boolean; bold: boolean; baseline: number };

export function labelBoundary({data, width, height}: Pick<ImageData, "width" | "height" | "data">, baseline?: number) {
  // For a separate paragraph require a clear gap just below the label.
  // Reject wraps or disconnected accents rather than erase part of a formula.
  if (baseline !== undefined) {
    const rows = new Uint8Array(height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[4*(y*width+x)+3]) { rows[y] = 1; break; }
      }
    }
    const first = rows.indexOf(1);
    if (first < 0) return;
    const end = rows.indexOf(0, first);
    if (end < 0) return;
    const split = rows.indexOf(1, end);
    if (Math.abs(end-baseline) <= baseline*.2 && split-end >= baseline*.1 && split > baseline) {
      return {first,split};
    }
    return;
  }
  const ink = new Uint8Array(width);
  let tall = -1;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      if (data[4*(y*width+x)+3] === 0) continue;
      ink[x] = 1;
      if (y < height*.2 || y >= height*.8) tall = x;
    }
    if (tall >= 0) break;
  }
  if (tall < 1) return;
  let split = tall;
  while (split && ink[split-1]) split--;
  const first = ink.indexOf(1);
  if (first >= 0 && first < split) return { first, split };
}
