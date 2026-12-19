export type Stencil = {
  width: number;
  height: number;
  data?: Uint8Array | null;
  bitmap?: ImageBitmap;
  interpolate?: boolean;
};

// PDF bitmap rows run from the top down. Merge equal spans on consecutive
// rows so enlarging a stencil cannot expose seams between adjacent pixels.
type Span = [left: number, top: number, right: number, bottom: number];
const spans = new WeakMap<Stencil, Span[]>();
export function stencilPath(source: Stencil, matrix: DOMMatrix) {
  const { width, height, data, bitmap } = source;
  if (source.interpolate || !(width > 0 && height > 0 && width * height <= 65536)) return;
  let rectangles = spans.get(source);
  if (!rectangles) {
    const stride = Math.ceil(width / 8);
    let alpha: Uint8ClampedArray | undefined;
    if (bitmap) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      alpha = ctx.getImageData(0, 0, width, height).data;
      canvas.width = canvas.height = 0;
    } else if (!data || data.length < height * stride) return;
    rectangles = [];
    const last = new Map<number, Span>();
    for (let y = 0; y < height; y++) {
      let start = -1;
      for (let x = 0; x <= width; x++) {
        const ink = x < width && (alpha ? alpha[4 * (y * width + x) + 3] :
          !(data![stride * y + (x >> 3)] & (128 >> (x % 8))));
        if (ink && start < 0) start = x;
        if (ink || start < 0) continue;
        const prior = last.get(start);
        if (prior && prior[2] === x && prior[3] === y) prior[3]++;
        else {
          const rect: Span = [start, y, x, y + 1];
          rectangles.push(rect);
          last.set(start, rect);
        }
        start = -1;
      }
    }
    spans.set(source, rectangles);
  }
  const { a, b, c, d, e, f } = matrix;
  let path = "";
  for (const [left, top, right, bottom] of rectangles) {
    const x = left / width, y = 1 - top / height;
    const w = (right - left) / width, h = (top - bottom) / height;
    path += `M${a*x+c*y+e} ${b*x+d*y+f}l${a*w} ${b*w}l${c*h} ${d*h}l${-a*w} ${-b*w}Z`;
  }
  return path;
}
