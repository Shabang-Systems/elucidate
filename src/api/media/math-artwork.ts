import type { Box, ImageCrop, MathArtwork } from "../scene";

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

// Measure once when decoding the preview. Keep the original pixels for
// stills and use the transparent margins only to register moving glyphs.
export function inkInsets({ data, width, height }: Pick<ImageData, "data" | "width" | "height">): ImageCrop | undefined {
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[4*(y*width+x)+3]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x+1);
      bottom = y+1;
    }
  }
  if (!right || (!left && !top && right === width && bottom === height)) return;
  return [left/width, top/height, (width-right)/width, (height-bottom)/height];
}

export function artworkInk(box: Box, art: MathArtwork): Box {
  const [l,t,r,b] = art.ink ?? [0,0,0,0];
  return {
    x: box.x + box.width * (art.x + l*art.width),
    y: box.y + box.height * (art.y + t*art.height),
    width: box.width * art.width * (1-l-r),
    height: box.height * art.height * (1-t-b),
  };
}
