import { fitPath, incoming, reverseKnots, worldKnots } from "./path";
import type { Scene } from "./scene";

export function canJoin(scene: Scene, ids: string[]) {
  return ids.length > 1 && ids.every(id => {
    const content = scene.objects[id]?.content;
    return content?.kind === "path" && !content.closed;
  });
}

// Grow both ends of the first path. Reversing a cubic negates its tangent.
export function joinPaths(scene: Scene, ids: string[]) {
  if (!canJoin(scene, ids)) return;
  const paths = ids.map(id => {
    const o = scene.objects[id];
    const base = o.parent && scene.slides[o.parent];
    if (o.content.kind !== "path") return [];
    return worldKnots(o.content, { ...o, x: o.x + (base ? base.x : 0), y: o.y + (base ? base.y : 0) });
  });
  const chain = paths.shift()!;
  while (paths.length) {
    let distance = Infinity, index = 0, prepend = false, reverse = false;
    for (const [i, path] of paths.entries()) {
      for (const front of [false, true]) {
        const a = chain[front ? 0 : chain.length - 1];
        for (const last of [false, true]) {
          const b = path[last ? path.length - 1 : 0];
          const gap = Math.hypot(a.x - b.x, a.y - b.y);
          if (gap >= distance) continue;
          distance = gap;
          index = i;
          prepend = front;
          reverse = last !== front;
        }
      }
    }
    const [next] = paths.splice(index, 1);
    const path = reverse ? reverseKnots(next) : next;
    const a = prepend ? path[path.length - 1] : chain[chain.length - 1];
    const b = prepend ? chain[0] : path[0];
    if (distance < 1e-7) {
      // Weld coincident anchors while preserving each side's own control point.
      const merged = prepend ? b : a;
      merged.incoming = incoming(a) ?? { x: 0, y: 0 };
      merged.handle = b.handle;
      merged.straight = a.straight;
      if (prepend) path.pop();
      else path.shift();
    } else {
      // Bridge the gap without extending either source curve's tangent.
      b.straight = true;
    }
    if (prepend) chain.unshift(...path);
    else chain.push(...path);
  }
  const { x, y, width, height, content } = fitPath("pen", chain, false);
  return { type: "joinPaths" as const, id: ids[0], remove: ids.slice(1), origin: { x, y }, width, height, content };
}
