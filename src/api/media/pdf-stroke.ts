import init, { type PathKit } from "../../../vendor/pathkit/pathkit.mjs";
import type { Graphics } from "./pdf";
import { intersectFill } from "./pdf-intersection";

let engine: Promise<PathKit> | undefined;

function matrix(t: DOMMatrix) {
  return [t.a, t.c, t.e, t.b, t.d, t.f, 0, 0, 1];
}

// PDF strokes expand in user space. Clipping the centerline instead would
// add caps at cuts and miss partial strokes whose center lies outside.
export async function strokeOutline(data: string, state: Graphics, kit?: PathKit) {
  const t = state.transform;
  const scale = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c));
  if (!scale) return [];
  if (!kit) {
    engine ??= import("../../../vendor/pathkit/pathkit.wasm?url")
      .then(wasm => init({ locateFile: () => wasm.default }));
    kit = await engine;
  }
  const path = kit.FromSVGString(data);
  if (!path) return [];
  try {
    path.transform(matrix(t.inverse()));
    const [pattern, phase] = state.dash ?? [[], 0];
    if (pattern.length === 1 || pattern.length === 2)
      path.dash(pattern[0], pattern[1] ?? pattern[0], phase);
    const { BUTT, ROUND, SQUARE } = kit.StrokeCap;
    const { MITER, BEVEL } = kit.StrokeJoin;
    if (!path.stroke({
      width: state.width || 1 / scale,
      cap: [BUTT, ROUND, SQUARE][state.cap] ?? BUTT,
      join: [MITER, kit.StrokeJoin.ROUND, BEVEL][state.join] ?? MITER,
      miter_limit: state.miter ?? 10,
    })) return [];
    const outline = path.transform(matrix(t)).toSVGString();
    return outline ? intersectFill(outline, false, state.clips ?? []) : [];
  } finally {
    path.delete();
  }
}
