import type { Scene } from "../scene";
import { fitPath, worldKnots } from "../path";
import { mix, mixAngle } from "../morph/contour";

type Item = Pick<Scene["objects"][string], "x" | "y" | "width" | "height" | "content">;

function linePose(item: Item) {
  const path = item.content;
  if (path.kind !== "path" || path.tool !== "line" || path.nodes.length !== 2) return;
  const [tail, tip] = worldKnots(path, item);
  const x = tip.x - tail.x, y = tip.y - tail.y;
  return { tail, tip, angle: Math.atan2(y, x) * 180 / Math.PI, length: Math.hypot(x, y) };
}

// Browser preview follows the native line sampler, including fixed-end pivots.
export function interpolateLine(start: Item, end: Item, t: number) {
  if (t === 0 || t === 1) return;
  if (start.x === end.x && start.y === end.y && start.width === end.width && start.height === end.height &&
    start.content.kind === "path" &&
    end.content.kind === "path" && start.content.nodes === end.content.nodes) return;
  const a = linePose(start), b = linePose(end);
  if (!a || !b) return;
  const tailFixed = a.tail.x === b.tail.x && a.tail.y === b.tail.y;
  const tipFixed = a.tip.x === b.tip.x && a.tip.y === b.tip.y;
  if (tailFixed && tipFixed) return;
  const angle = mixAngle(a.angle, b.angle, t) * Math.PI / 180;
  const length = Math.max(0, mix(a.length, b.length, t));
  const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length;
  const tail = tailFixed ? a.tail : tipFixed ? { x: a.tip.x - dx, y: a.tip.y - dy } : {
    x: (mix(a.tail.x + a.tip.x, b.tail.x + b.tip.x, t) - dx) / 2,
    y: (mix(a.tail.y + a.tip.y, b.tail.y + b.tip.y, t) - dy) / 2,
  };
  return fitPath("line", [tail, { x: tail.x + dx, y: tail.y + dy }], false);
}
