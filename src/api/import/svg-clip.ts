import { fillShape } from "../media/pdf-intersection";
import type { Box } from "../scene";
import { svgGeometry, svgInstance, svgMask, svgTransform } from "./svg-geometry";
import { defaults, svgPaint, svgViewport } from "./svg-style";

type Budget = { active: Set<Element>; characters: number; remaining: number };

// Object-relative clips use the original geometric bounds, before clipping,
// strokes or the owner's transform. Child transforms are part of those bounds.
function svgBounds(node: Element, matrix: DOMMatrix, budget: Budget, viewport: typeof defaults.viewport): Box | undefined {
  if (--budget.remaining < 0) return;
  if (node.localName === "g" || node.localName === "svg") {
    let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
    for (const child of node.children) {
      if (["title","desc","metadata","defs","clipPath","linearGradient","radialGradient"].includes(child.localName)) continue;
      const space = svgTransform(child, matrix, viewport);
      const bounds = space && svgBounds(child, space, budget, viewport);
      if (!bounds) return;
      x = Math.min(x, bounds.x);
      y = Math.min(y, bounds.y);
      right = Math.max(right, bounds.x + bounds.width);
      bottom = Math.max(bottom, bounds.y + bounds.height);
    }
    if (right >= x && bottom >= y) return { x, y, width: right-x, height: bottom-y };
    return;
  }
  if (node.localName === "use") {
    const target = svgInstance(node, budget.active);
    if (!target) return;
    const space = svgTransform(target, matrix, viewport);
    budget.active.add(target);
    const bounds = space && svgBounds(target, space, budget, viewport);
    budget.active.delete(target);
    return bounds;
  }
  const d = svgGeometry(node, viewport);
  if (!d || (budget.characters -= d.length) < 0) return;
  return fillShape(svgMask(d, matrix).contours, false).bounds;
}

// Siblings in a clipPath form a union. Nested clips intersect later, when
// painting the path. Preserve each sibling's winding rule until the union.
export function svgBoundary(node: Element, parent: DOMMatrix, budget: Budget,
  inherited: typeof defaults, owner?: Element): ReturnType<typeof fillShape> | undefined {
  if (--budget.remaining < 0) return;
  let matrix = svgTransform(node, parent, inherited.viewport);
  const paint = svgPaint(node, inherited, budget);
  if (!matrix || !paint || paint.clip) return;
  if (node.localName === "clipPath") {
    // The clip's transform is expressed in the owner's coordinate system.
    // Scale the child coordinates into the owner's box only after that.
    if (node.getAttribute("clipPathUnits") === "objectBoundingBox") {
      if (!owner) return;
      const bounds = svgBounds(owner, new DOMMatrix(), budget, inherited.viewport);
      if (!bounds || !bounds.width || !bounds.height) return;
      paint.viewport = svgViewport(1, 1);
      matrix = matrix.translate(bounds.x, bounds.y).scale(bounds.width, bounds.height);
    }
    const parts: ReturnType<typeof fillShape>[] = [];
    for (const child of node.children) {
      if (["title","desc","metadata"].includes(child.localName)) continue;
      if (child.localName === "clipPath") return;
      const part = svgBoundary(child, matrix, budget, paint);
      if (!part) return;
      parts.push(part);
    }
    // Pairwise unions avoid reprocessing every earlier contour on each addition.
    for (let stride = 1; stride < parts.length; stride *= 2) {
      for (let i = 0; i+stride < parts.length; i += stride*2) parts[i] = parts[i].unite(parts[i+stride]);
    }
    return parts[0];
  }
  if (node.children.length) return;
  if (node.localName === "use") {
    const target = svgInstance(node, budget.active);
    if (!target) return;
    budget.active.add(target);
    const region = svgBoundary(target, matrix, budget, paint);
    budget.active.delete(target);
    return region;
  }
  const d = svgGeometry(node, paint.viewport);
  if (!d || (budget.characters -= d.length) < 0) return;
  return fillShape(svgMask(d, matrix).contours, paint.clipOdd);
}
