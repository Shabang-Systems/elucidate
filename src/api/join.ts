import { fitPath, type Knot } from "./path";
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
    return o.content.nodes.map(({ x, y, handle }): Knot => ({
      x: (base ? base.x : 0) + o.x + x * o.width,
      y: (base ? base.y : 0) + o.y + y * o.height,
      handle: handle && { x: handle.x * o.width, y: handle.y * o.height },
    }));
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
    const [path] = paths.splice(index, 1);
    if (reverse) {
      path.reverse();
      for (const node of path) if (node.handle) node.handle = { x: -node.handle.x, y: -node.handle.y };
    }
    const a = prepend ? path[path.length - 1] : chain[chain.length - 1];
    const b = prepend ? chain[0] : path[0];
    if (distance < 1e-7 && !a.handle && !b.handle) {
      if (prepend) path.pop();
      else path.shift();
    }
    if (prepend) chain.unshift(...path);
    else chain.push(...path);
  }
  const { x, y, width, height, content } = fitPath("pen", chain, false);
  return { type: "joinPaths" as const, id: ids[0], remove: ids.slice(1), origin: { x, y }, width, height, content };
}
