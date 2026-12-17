import { OPS } from "../../../vendor/pdfjs/pdf.min.mjs";
import { pathData } from "../path";
import { appendPath } from "./pdf-path";

export type GlyphProgram = { fnArray: number[]; argsArray: unknown[][] };
type Mask = { width: number; height: number; data: Uint8Array };

// Type 3 fonts encode glyphs as PDF drawing commands, sometimes using a
// one-bit stencil. Keep the ink geometry independent of the current color.
const compiled = new WeakMap<GlyphProgram, string>();
export function glyphProgram(program: GlyphProgram, matrix: number[] | undefined) {
  if (compiled.has(program)) return compiled.get(program);
  const stack: DOMMatrix[] = [];
  let m = new DOMMatrix(matrix),
    d = "";
  for (const [i, op] of program.fnArray.entries()) {
    const args = program.argsArray[i];
    if (op === OPS.save) stack.push(m);
    else if (op === OPS.restore) m = stack.pop() ?? m;
    else if (op === OPS.transform) m = m.multiply(new DOMMatrix(args as number[]));
    else if (op === OPS.constructPath) {
      const paths: Parameters<typeof appendPath>[0] = [];
      appendPath(paths, m, args[0] as number[], args[1] as number[]);
      for (const path of paths) d += pathData(path.nodes, path.closed);
    } else if (op === OPS.paintImageMaskXObject) {
      const { width, height, data } = args[0] as Mask;
      if (!data || width * height > 65536 || m.b || m.c) return;
      const stride = Math.ceil(width / 8);
      for (let y = 0; y < height; y++) {
        let start = -1;
        for (let x = 0; x <= width; x++) {
          const ink = x < width && !(data[stride * y + (x >> 3)] & (128 >> x % 8));
          if (ink && start < 0) start = x;
          if (!ink && start >= 0) {
            const w = (m.a * (x - start)) / width;
            d += `M${m.e + (m.a * start) / width} ${m.f + m.d * (1 - y / height)}h${w}v${-m.d / height}h${-w}Z`;
            start = -1;
          }
        }
      }
    }
  }
  compiled.set(program, d);
  return d;
}
