import type { Insertion } from "../api/import/write-slide";
import type { Build } from "./powerpoint-builds";

// A PowerPoint shape composites its text and paint before applying transparency.
// Reunite a backing and label only when no independent track needs two shapes.
export function labeledShapes(items: Insertion[], builds: Build[]) {
  const members = new Map<string, Set<string>>();
  const separate = new Set<string>();
  for (const {effects} of builds) {
    for (const {target, group, temporaryOpacity, paint, hue} of effects) {
      if ((temporaryOpacity !== undefined || hue !== undefined) && group) {
        const ids = members.get(group) ?? new Set<string>();
        ids.add(target);
        members.set(group, ids);
      } else if (!paint) separate.add(target);
    }
  }
  if (!members.size) return items;
  const pairs = new Map<string, string>();
  for (const [group, ids] of members) {
    if (ids.size === 2) for (const id of ids) pairs.set(id, group);
  }
  const result: Insertion[] = [];
  for (const label of items) {
    const shape = result[result.length - 1];
    const group = label.key && pairs.get(label.key);
    const a = shape?.item, b = label.item;
    if (group && label.key && shape?.key && pairs.get(shape.key) === group &&
        !shape.name && !label.name && !separate.has(shape.key) && !separate.has(label.key) &&
        a.content.kind === "rectangle" && !a.style?.radius && !a.rotation && !b.rotation &&
        b.content.kind === "text" && (!b.style?.background || b.style.background === "#00000000") &&
        b.x >= a.x && b.y >= a.y && b.x+b.width <= a.x+a.width && b.y+b.height <= a.y+a.height) {
      result[result.length - 1] = { ...shape, caption: { key: label.key, group, item: b },
        item: { ...a, groups: a.groups?.filter(id => id !== group) } };
    } else result.push(label);
  }
  return result;
}
