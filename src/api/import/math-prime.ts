import { equation } from "../media/math";
import { inkColumns, type MathPreview } from "./math-label";

// A cached apostrophe is high and short. A prime reaches almost to the
// baseline. Only move ink when every glyph has its own separate column.
export function primePlacement(pixels: ImageData, index: number, count: number, size: number,
  top: number, align: MathPreview["align"], advance: number) {
  const { width, height, data } = pixels;
  const row = {width, height:height-top, data:data.subarray(4*width*top)};
  let spans = inkColumns(row);
  if (spans.length < count) spans = inkColumns(row, true);
  if (spans.length !== count) return;
  const mark = spans[index], base = spans[index-1];
  if (!mark || !base || Math.abs(mark.top-base.top) > 1 || mark.bottom-mark.top > size*.32 ||
      mark.right-mark.left > size*.2 || base.bottom-base.top < size*.6 ||
      base.bottom-base.top > size*.85) return;
  const shift = Math.round(advance - (mark.right-mark.left));
  const left = align === "center" ? Math.ceil(shift/2) : align === "right" ? shift : 0;
  if (shift <= 0 || spans[0].left < left || spans[spans.length-1].right + shift - left > width) return;

  // The corners of slanted marks can be transparent. Sample the densest pixel.
  let ink = -1;
  for (let y = mark.top; y < mark.bottom; y++) {
    for (let x = mark.left; x < mark.right; x++) {
      const offset = 4*((y+top)*width+x);
      if (ink < 0 || data[offset+3] > data[ink+3]) ink = offset;
    }
  }
  const color = data.subarray(ink,ink+4);
  return { mark, left, right:shift-left, baseline:top+base.bottom, color };
}

export function restorePrime(ctx: CanvasRenderingContext2D, pixels: ImageData, source: string, em: number,
  top: number, align: MathPreview["align"]) {
  if (source.split("′").length !== 2 || /[’']/.test(source)) return false;
  let glyphs;
  try {
    glyphs = equation(source).glyphs.filter(g => g.path);
  } catch {
    return false;
  }
  const index = glyphs.findIndex(g => g.symbol === "2032");
  const glyph = glyphs[index], base = glyphs[index-1];
  if (!base || glyph.matrix.a !== base.matrix.a || glyph.matrix.f !== base.matrix.f ||
      glyphs.some((g,i) => i && g.matrix.e <= glyphs[i-1].matrix.e)) return false;
  const size = em * glyph.matrix.a;
  const position = primePlacement(pixels, index, glyphs.length, size, top, align, equation("′").width * size / 1000);
  if (!position) return false;
  const { width, height } = pixels;
  const { mark, left, right, baseline, color } = position;
  const path = new Path2D(glyph.path);
  ctx.clearRect(0,top,width,height-top);
  ctx.putImageData(pixels,-left,0,0,top,mark.left,height-top);
  ctx.putImageData(pixels,right,0,mark.right,top,width-mark.right,height-top);
  ctx.save();
  ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${color[3]/255})`;
  ctx.translate(mark.left-left,baseline);
  ctx.scale(size/1000,-size/1000);
  ctx.fill(path);
  ctx.restore();
  return true;
}
