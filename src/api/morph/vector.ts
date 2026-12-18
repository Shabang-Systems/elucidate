import { animationStyle } from "../cels/values";
import { equivalent } from "../equivalent";
import { arcData, fullCircle } from "../arc";
import { contours, incoming, pathData, worldKnots } from "../path";
import type { Point } from "../scene";
import { defaultCircle } from "../style";
import { savedStyle } from "../selection-style";
import type { Item } from "../../components/scene";
import type { Contour } from "./contour";

export function paint(item: Item) {
  return item.style ?? (item.content ? savedStyle({content:item.content}) : defaultCircle);
}

export function samePaint(a: Item, b: Item, scope: "object" | "glyphs" = "object") {
  if (a.style === b.style) return true;
  const left = animationStyle(paint(a), a.content), right = animationStyle(paint(b), b.content);
  // Measured glyph positions already include the gutter. Painting two
  // translucent copies of identical ink would dim it halfway through a move.
  if (scope === "glyphs" && left.typography && right.typography) {
    left.typography.bulletAlign = right.typography.bulletAlign;
    left.typography.bulletGap = right.typography.bulletGap;
  }
  return equivalent(left, right);
}

export function vectorPath(item: Item) {
  const { content, x, y, width: w, height: h } = item;
  if (content?.kind === "path") return {
    d: pathData(content.nodes, content.closed, w, h), x, y, closed: content.closed,
  };
  if (content?.kind === "circle") return {
    d: arcData(content.arc ?? fullCircle, w / 2), x: x + w / 2, y: y + h / 2, closed: true,
  };
  const r = content?.kind === "frame" ? Math.min(w / 2, h / 2, content.layout.radius) : 0;
  const d = r ? `M${r} 0 H${w-r} Q${w} 0 ${w} ${r} V${h-r} Q${w} ${h} ${w-r} ${h} H${r} Q0 ${h} 0 ${h-r} V${r} Q0 0 ${r} 0 Z`
    : `M0 0H${w}V${h}H0Z`;
  return { d, x, y, closed: true };
}

export type Outline = Contour & { knots: number[] };

// Knot indices survive flattening, so a manual pair can pin actual Bézier anchors.
export function vectorContours(item: Item): Outline[] {
  const { content } = item;
  const outlines: Outline[] = [];
  if (content?.kind === "path") {
    for (const nodes of contours(worldKnots(content, item))) {
      const points: Point[] = [], knots: number[] = [];
      for (const [index, a] of nodes.entries()) {
        knots.push(points.length);
        const b = nodes[index + 1] ?? (content.closed ? nodes[0] : null);
        if (!b) { points.push(a); break; }
        const out = b.straight ? undefined : a.handle, into = b.straight ? undefined : incoming(b);
        const steps = out || into ? 32 : Math.max(1, Math.round(128 / nodes.length));
        for (let i = 0; i < steps; i++) {
          const t = i / steps, u = 1 - t;
          const at = (key: keyof Point) => a[key] + (b[key] - a[key]) * (out || into ? t * t * (3 - 2 * t) : t)
            + 3 * t * u * (u * (out?.[key] ?? 0) + t * (into?.[key] ?? 0));
          points.push({ x: at("x"), y: at("y") });
        }
      }
      outlines.push({ points, knots, closed: content.closed });
    }
  } else {
    const { d, x, y } = vectorPath(item);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    for (const part of d.split(/(?=M)/)) {
      path.setAttribute("d", part);
      const length = path.getTotalLength();
      const points = Array.from({ length: 256 }, (_, i) => {
        const p = path.getPointAtLength(i * length / 256);
        return { x: x + p.x, y: y + p.y };
      });
      const first = d.startsWith("M0 0H") ? Math.round(256 * item.width / length) : 64;
      outlines.push({ points, closed: true, knots: [0, first, 128, first + 128] });
    }
  }
  return outlines;
}
