import type { PathKit } from "../../../vendor/pathkit/pathkit.mjs";
import { shadingPaint } from "./pdf-gradient";
import { renderTile } from "./pdf-tile";
import { pdfPaint } from "./pdf-graphics";
import { OPS } from "../../../vendor/pdfjs/pdf.min.mjs";
import { clipPolygon, convexClip, type PdfClip } from "./pdf-clip";
import { pathData, pathBounds, fitPath, type Knot } from "../path";
import { defaultPath, strokeJoins } from "../style";
import type { Artwork, Graphics } from "./pdf";

type Subpath = { nodes: Knot[]; closed: boolean; rectangle?: "aligned" | "rotated" };

// A single contour can cross itself. Only a rectangle is known to have
// the same interior under both winding rules without examining its edges.
function needsParity(paths: Subpath[]) {
  return paths.length > 1 || (paths.length === 1 && !paths[0].rectangle);
}

// PDF paths can accumulate over several operator batches before a single paint.
export function appendPath(paths: Subpath[], transform: DOMMatrix, ops: number[], coords: number[]) {
  let cursor = 0;
  const read = () => ({ x: coords[cursor++], y: coords[cursor++] });
  const project = ({ x, y }: Knot) => {
    const p = transform.transformPoint({ x, y });
    return { x: p.x, y: p.y };
  };
  for (const op of ops) {
    let path = paths[paths.length - 1];
    // After h or re the current point is the contour's start. Continuing
    // from it opens a new contour without inheriting the closing tangent.
    if (path?.closed && op !== OPS.closePath && op !== OPS.moveTo && op !== OPS.rectangle) {
      const { x, y } = path.nodes[0];
      path = { nodes: [{ x, y }], closed: false };
      paths.push(path);
    }
    if (op === OPS.rectangle) {
      const { x, y } = read(),
        { x: w, y: h } = read();
      const corners = [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
      const aligned = (!transform.b && !transform.c) || (!transform.a && !transform.d);
      paths.push({
        rectangle: w && h ? (aligned ? "aligned" : "rotated") : undefined,
        nodes: (w && h ? corners : [corners[0], corners[2]]).map(project),
        closed: !!(w && h),
      });
    } else if (op === OPS.moveTo) paths.push({ nodes: [project(read())], closed: false });
    else if (op === OPS.closePath) {
      if (!path) continue;
      path.closed = true;
      // PDF writes a closing cubic all the way to its start. The editor
      // stores that final control on the first knot of each contour.
      const { nodes } = path;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (nodes.length > 3 && last.incoming && first.x === last.x && first.y === last.y) {
        first.incoming = last.incoming;
        nodes.pop();
      }
    } else if (op === OPS.lineTo) path.nodes.push({ ...project(read()), straight: true });
    else {
      const previous = path.nodes[path.nodes.length - 1];
      const first = op === OPS.curveTo2 ? previous : project(read());
      const second = project(read());
      const end = op === OPS.curveTo3 ? second : project(read());
      if (!previous.handle && !previous.incoming) previous.incoming = { x: 0, y: 0 };
      previous.handle = { x: first.x - previous.x, y: first.y - previous.y };
      path.nodes.push({ ...end, incoming: { x: second.x - end.x, y: second.y - end.y } });
    }
  }
}

export function boundsClip(transform: DOMMatrix, [x, y, right, top]: number[]): PdfClip {
  const bounds: Subpath[] = [];
  appendPath(bounds, transform, [OPS.rectangle], [x, y, right - x, top - y]);
  return convexClip(bounds[0].nodes, true) ?? { contours: [], evenOdd: false };
}

// PDF composites all the contours of a stroke in a single pass.
function needsSharedStroke(state: Graphics, paths: Subpath[]) {
  if ((state.strokeAlpha ?? 1) === 1 && !state.mask && (state.blend ?? "normal") === "normal") return false;
  // Independently editable strokes are safe if their painted bounds are
  // disjoint. Accumulate a conservative envelope in one linear pass.
  const { a, b, c, d } = state.transform;
  const width = state.width * Math.sqrt(Math.abs(a*d - b*c)) || 1;
  const miter = state.join === 0 && paths.some(p => p.nodes.length > 2) ? state.miter : 1;
  const reach = width * Math.max(state.cap === 2 ? Math.SQRT2 : 1, miter);
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const { nodes, closed } of paths) {
    const { x, y, width, height } = pathBounds(nodes, closed);
    if (x < right + reach && y < bottom + reach && x + width > left - reach && y + height > top - reach)
      return true;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  }
  return false;
}

export async function paintPath(items: Artwork[], paths: Subpath[], state: Graphics, op: number, kit?: PathKit) {
  // A fully painted one-pixel stencil fills the transformed image square.
  if (op === OPS.paintSolidColorImageMask) {
    appendPath(paths, state.transform, [OPS.rectangle], [0, 0, 1, 1]);
    op = OPS.fill;
  }
  if (op !== OPS.fill && op !== OPS.eoFill) {
    // A close-and-paint operator closes only the current subpath.
    const close = op === OPS.closeStroke || op === OPS.closeFillStroke || op === OPS.closeEOFillStroke;
    if (close && paths.length) {
      paths = paths.slice();
      paths[paths.length - 1] = { ...paths[paths.length - 1], closed: true };
    }
    const t = state.transform;
    const determinant = t.a * t.d - t.b * t.c;
    const scale = Math.sqrt(Math.abs(determinant));
    // A constant-width stroke survives only perpendicular, equal-length
    // axes. Reflections reverse the expected direction of the second axis.
    const sign = Math.sign(determinant);
    const stretch = Math.hypot(t.a - sign * t.d, t.b + sign * t.c);
    const fill = op !== OPS.stroke && op !== OPS.closeStroke;
    // A native path has one closure flag. Square end markers apply only
    // at the outermost endpoints, so expand those caps before compositing.
    const mixed = paths.length > 1 && paths.some(p =>
      p.closed !== paths[0].closed || (!p.closed && state.cap === 2)) && needsSharedStroke(state, paths);
    const outline = mixed || state.strokePattern || (state.fillPattern && fill) ||
      state.dash?.[0].some(length => length > 0) ||
      (state.width > 0 && (stretch > scale * 1e-6 || state.width * scale > 100));
    const radius = (state.width || 1 / scale) * Math.hypot(t.a, t.b, t.c, t.d) / 2;
    const reach = state.join === 0 && paths.some(p => p.nodes.length > 2)
      ? state.miter : state.cap === 2 ? Math.SQRT2 : 1;
    const contained = !outline && (state.clips ?? []).every(clip => "points" in clip &&
      paths.every(p => clipPolygon(p.nodes, clip, radius * reach) === p.nodes));
    // Fill implicitly closes every subpath. Stroking follows the original
    // contours, including open ends and edges removed by the even-odd rule.
    const evenOdd = op === OPS.eoFillStroke || op === OPS.closeEOFillStroke;
    if (fill && (!contained || paths.some(p => !p.closed) || (evenOdd && needsParity(paths)))) {
      await paintContours(items, paths, state, evenOdd ? OPS.eoFill : OPS.fill);
      if (contained) return paintContours(items, paths, state, OPS.stroke);
    }
    if (!contained) {
      const data = paths.map(part => pathData(part.nodes, part.closed)).join("");
      if (!data) return;
      const { strokeOutline } = await import("./pdf-stroke");
      const nodes = await strokeOutline(data, state, kit);
      if (nodes.length) await paintContours(items, [{ nodes, closed: true }],
        { ...state, clips: undefined, fillPattern: state.strokePattern, fill: state.stroke, alpha: state.strokeAlpha }, OPS.fill);
      return;
    }
  }
  return paintContours(items, paths, state, op);
}

async function paintContours(items: Artwork[], paths: Subpath[], state: Graphics, op: number) {
  const fill = op !== OPS.stroke && op !== OPS.closeStroke;
  const stroke = op !== OPS.fill && op !== OPS.eoFill;
  const evenOdd = op === OPS.eoFill || op === OPS.eoFillStroke || op === OPS.closeEOFillStroke;
  const cap = (["flat", "round", "square"] as const)[state.cap];
  const { style: paint, opacity } = pdfPaint(state, fill, stroke);
  const style = { ...defaultPath, ...paint };
  const pattern = fill && state.fillPattern;
  const masks = fill && !stroke ? state.clips ?? [] : [];
  const clips = pattern && "shading" in pattern && pattern.shading[2]
    ? [...masks, boundsClip(pattern.transform, pattern.shading[2])] : masks;
  const original = paths;
  let intersect = evenOdd && needsParity(paths);
  for (const clip of clips) {
    if (intersect || !("points" in clip)) {
      intersect = true;
      break;
    }
    const clipped: Subpath[] = [];
    for (const part of paths) {
      const nodes = clipPolygon(part.nodes, clip);
      if (!nodes) {
        intersect = true;
        break;
      }
      if (nodes.length) clipped.push(nodes === part.nodes ? part : { nodes, closed: true });
    }
    paths = clipped;
  }
  if (intersect) {
    const { intersectFill } = await import("./pdf-intersection");
    const nodes = intersectFill(original.map(path => path.nodes), evenOdd, clips);
    paths = [{ nodes, closed: true }];
  }
  // Nonzero fills compute winding across the entire paint operation. Splitting
  // the contours paints over counters in outlined type when a PDF is edited.
  if (paths.length > 1 && ((fill && !evenOdd) || (stroke && needsSharedStroke(state, paths)))) {
    const nodes: Knot[] = [];
    for (const part of paths) {
      if (part.nodes.length < 2) continue;
      for (const point of part.nodes) {
        nodes.push(nodes.length && point === part.nodes[0] ? { ...point, move: true } : point);
      }
    }
    paths = [{ nodes, closed: fill || paths[0].closed }];
  }
  for (const { nodes, closed, rectangle } of paths) {
    if (nodes.length < 2) continue;
    const close = closed || fill;
    const line = nodes.length === 2 && !nodes[0].handle && !nodes[1].incoming;
    if (line && !stroke) continue;
    // Two knots can bound a filled segment. Give the closing chord a
    // third anchor without changing the source contour used by a later clip.
    const points = close && !line && nodes.length === 2
      ? [...nodes, { x: (nodes[0].x + nodes[1].x) / 2, y: (nodes[0].y + nodes[1].y) / 2, straight: true }] : nodes;
    const { content, ...box } = fitPath(line ? "line" : "pen", points, close && points.length > 2);
    for (const node of content.nodes) {
      node.x = Math.min(1, Math.max(0, node.x));
      node.y = Math.min(1, Math.max(0, node.y));
    }
    const gradient = pattern && "shading" in pattern && shadingPaint(pattern.shading, box, pattern.transform);
    const raster = pattern && !gradient && ("args" in pattern ? pattern : pattern.fallback);
    if (raster) {
      const { cell } = raster;
      const source = cell ? raster.source : await renderTile(raster, box);
      if (!source) continue;
      const tile = cell && {
        enabled: true, flipX: false, flipY: false, width: cell.width, height: cell.height,
        x: (cell.x - box.x) % cell.width, y: (cell.y - box.y) % cell.height,
      };
      items.push({
        ...box, opacity, raster: source.raster,
        content: { kind: "image", src: source.src, tile },
        ...(rectangle !== "aligned" && { clipMasks: [{ ...box, path: pathData(nodes, true) }] }),
      });
      continue;
    }
    const appearance = { ...style, ...gradient };
    if (stroke && nodes.length > 2) {
      appearance.strokeJoin = strokeJoins[state.join] ?? "miter";
      if (state.miter >= 1) appearance.miterLimit = state.miter;
    }
    items.push({
      ...box, opacity,
      style: close ? appearance : { ...appearance, startCap: cap, endCap: cap },
      content: rectangle === "aligned" ? { kind: "rectangle" } : content,
    });
  }
}
