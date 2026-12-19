import { OPS } from "../../../vendor/pdfjs/pdf.min.mjs";
import { pathData } from "../path";
import { stencilPath, type Stencil } from "./pdf-stencil";
import { appendPath } from "./pdf-path";

export type GlyphProgram = { fnArray: number[]; argsArray: unknown[][] };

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
      const outline = stencilPath(args[0] as Stencil, m);
      if (outline === undefined) return;
      d += outline;
    }
  }
  compiled.set(program, d);
  return d;
}
