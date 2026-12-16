import { subtree } from "./frame";
import type { Scene } from "./scene";

export type StackAction = "backward" | "forward" | "back" | "front";

// The outline is a preorder traversal. Move complete subtrees among siblings.
export function reorder(scene: Scene, ids: string[], action: StackAction) {
  const selected = new Set(ids);
  const covered = subtree(scene, ids);
  const siblings = new Map<string | null, string[]>();
  const roots: string[] = [];
  for (const id of scene.objectOrder) {
    const o = scene.objects[id];
    const parent = o.frame ?? o.parent;
    if (!siblings.has(parent)) {
      siblings.set(parent, []);
      if (!o.frame) roots.push(id);
    }
    siblings.get(parent)!.push(id);
    if (o.frame && covered.has(o.frame)) selected.delete(id);
  }
  for (const list of siblings.values()) {
    const forward = action === "forward" || action === "front";
    if (forward) list.reverse();
    if (action === "back" || action === "front") {
      list.sort((a, b) => Number(selected.has(b)) - Number(selected.has(a)));
    } else {
      for (let i = 1; i < list.length; i++) {
        if (selected.has(list[i]) && !selected.has(list[i - 1])) [list[i - 1], list[i]] = [list[i], list[i - 1]];
      }
    }
    if (forward) list.reverse();
  }
  const order: string[] = [];
  for (const root of roots) {
    const parent = scene.objects[root].parent;
    const start = order.length;
    const stack = siblings.get(parent)!.slice().reverse();
    while (stack.length) {
      const id = stack.pop()!;
      order.push(id);
      const children = siblings.get(id);
      if (children) for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    if (parent) scene.slides[parent].children = order.slice(start);
  }
  scene.objectOrder = order;
}
