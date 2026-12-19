import init, { type PathKit } from "../../../vendor/pathkit/pathkit.mjs";
import type { Graphics } from "./pdf";
import { intersectFill } from "./pdf-intersection";

let engine: Promise<PathKit> | undefined;

function matrix(t: DOMMatrix) {
  return [t.a, t.c, t.e, t.b, t.d, t.f, 0, 0, 1];
}

// PDF strokes expand in user space. Clipping the centerline instead would
// add caps at cuts and miss partial strokes whose center lies outside.
export async function strokeOutline(data: string, state: Pick<Graphics, "transform" | "width" | "cap" | "join" | "miter" | "dash" | "clips">, kit?: PathKit) {
  const t = state.transform;
  const scale = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c));
  if (!scale) return [];
  if (!kit) {
    engine ??= import("../../../vendor/pathkit/pathkit.wasm?url")
      .then(wasm => init({ locateFile: () => wasm.default }));
    kit = await engine;
  }
  const source = kit.FromSVGString(data);
  if (!source) return [];
  // Odd PDF patterns reverse on/off roles on their second pass. PathKit
  // accepts one interval per period, so layer the intervals before stroking.
  const [pattern, phase] = state.dash ?? [[], 0];
  const cycle = pattern.length % 2 ? pattern.concat(pattern) : pattern;
  const period = cycle.reduce((sum, length) => sum + length, 0);
  const path = cycle.length > 2 && period > 0 ? kit.NewPath() : source;
  try {
    source.transform(matrix(t.inverse()));
    let offset = 0;
    for (let i = 0; period > 0 && i < cycle.length; i += 2) {
      const segment: typeof path = path === source ? source : source.copy();
      try {
        if (!segment.dash(cycle[i], period - cycle[i], phase - offset)) return [];
        if (segment !== path) path.addPath(segment);
      } finally {
        if (segment !== source) segment.delete();
      }
      offset += cycle[i] + cycle[i + 1];
    }
    const { BUTT, ROUND, SQUARE } = kit.StrokeCap;
    const { MITER, BEVEL } = kit.StrokeJoin;
    // Dash lengths follow the source transform. A zero-width hairline
    // gets its one-unit width only after the centerline reaches page space.
    if (!state.width) path.transform(matrix(t));
    if (!path.stroke({
      width: state.width || 1,
      cap: [BUTT, ROUND, SQUARE][state.cap] ?? BUTT,
      join: [MITER, kit.StrokeJoin.ROUND, BEVEL][state.join] ?? MITER,
      miter_limit: state.miter ?? 10,
    })) return [];
    if (state.width) path.transform(matrix(t));
    const outline = path.toSVGString();
    return outline ? intersectFill(outline, false, state.clips ?? []) : [];
  } finally {
    if (path !== source) path.delete();
    source.delete();
  }
}
