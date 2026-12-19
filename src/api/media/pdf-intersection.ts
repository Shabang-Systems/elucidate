import paper from "./pdf-geometry";
import { pathData, type Knot } from "../path";
import type { PdfClip } from "./pdf-clip";

export function fillShape(contours: Knot[][] | string, evenOdd: boolean) {
  const path = new paper.CompoundPath(typeof contours === "string" ? contours : contours.map(nodes => pathData(nodes, true)).join(""));
  path.fillRule = evenOdd ? "evenodd" : "nonzero";
  return path;
}

export function clipShape(mask: PdfClip) {
  return "points" in mask ? fillShape([mask.points], false) : fillShape(mask.contours, mask.evenOdd);
}

// Operate on the complete fill so holes and disconnected islands survive.
export function intersectFill(contours: Knot[][] | string, evenOdd: boolean, masks: PdfClip[], closed = true) {
  let result = fillShape(contours, evenOdd);
  for (const mask of masks) result = result.intersect(clipShape(mask));
  if (!masks.length && evenOdd) result = result.resolveCrossings();
  return fillNodes(result, closed);
}

// Copy only geometry back to the scene. Paper handles are relative vectors.
export function fillNodes(result: ReturnType<typeof fillShape>, closed = true) {
  const nodes: Knot[] = [];
  for (const path of result.children ?? [result]) {
    if (path.segments.length < 2) continue;
    const start = nodes.length;
    for (const [i, { point, handleIn, handleOut }] of path.segments.entries()) {
      const node: Knot = { x: point.x, y: point.y };
      if (!i && nodes.length) node.move = true;
      if (handleOut.x || handleOut.y) node.handle = { x: handleOut.x, y: handleOut.y };
      if (node.handle || handleIn.x || handleIn.y) node.incoming = { x: handleIn.x, y: handleIn.y };
      nodes.push(node);
    }
    // A closed pen path needs three anchors. Preserve the returning tangent
    // of a two-segment lens on an explicit final point.
    if (closed && path.segments.length === 2) {
      const first = nodes[start];
      nodes.push({ x: first.x, y: first.y, incoming: first.incoming });
      first.straight = true;
    }
  }
  return nodes;
}
