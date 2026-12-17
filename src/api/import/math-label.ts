// Office can cache a text run in the author's font even when playback
// substitutes another family. Only separate ink across a clear column.
export type MathLabel = { text: string; font: string; size: number; fill: string };

export function labelBoundary({data, width, height}: Pick<ImageData, "width" | "height" | "data">) {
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
