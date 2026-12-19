import type { Film } from "./film";

// A layer's transform can live on an anonymous wrapper around its artwork.
function layerKey(film: Film, index: number): string | undefined {
  let node = film.nodes[index];
  while (typeof node === "object") {
    if (node.attrs.id) return node.attrs.id;
    if (node.children.length !== 1) break;
    node = film.nodes[node.children[0]];
  }
}

// Keep the DOM and the previous frame's indices in the same order. Moving a
// layer past a sibling should leave both layers' decoded pictures intact.
export function alignLayers(parent: Element, film: Film, before: number[], after: number[]) {
  const keys = before.map(id => layerKey(film, id));
  const next = after.map(id => layerKey(film, id));
  if (next.every((key, i) => key === keys[i])) return before;

  const slots = new Map<string, number>();
  keys.forEach((key, i) => { if (key) slots.set(key, i); });
  const order = next.map((key, i) => {
    if (!key) return i < before.length && !keys[i] ? i : undefined;
    const slot = slots.get(key);
    slots.delete(key);
    return slot;
  });
  if (!order.some((slot, i) => slot !== undefined && slot !== i)) return before;

  // Older engines reset embedded documents on insertBefore.
  if (!parent.moveBefore && parent.querySelector("iframe")) return before;
  const children = Array.from(parent.childNodes);
  const retained = new Set(order);
  children.forEach((child, i) => { if (!retained.has(i)) child.remove(); });
  return order.map((slot, i) => {
    const at = parent.childNodes[i] ?? null;
    if (slot === undefined) {
      parent.insertBefore(parent.ownerDocument.createComment(""), at);
      return undefined;
    }
    const child = children[slot];
    if (child !== at) {
      if (parent.moveBefore) parent.moveBefore(child, at);
      else parent.insertBefore(child, at);
    }
    return before[slot];
  });
}
