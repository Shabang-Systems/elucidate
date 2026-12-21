import type { Item } from "../scene";
import { STRINGS } from "../../assets/strings.js";

const labels = { ...STRINGS.editor, image: STRINGS.media.image, html: STRINGS.media.html, svg: STRINGS.media.svg,
  math: STRINGS.equation.label, path: STRINGS.animation.path };

export function objectHierarchy(items: Map<string, Item>, id: string) {
  const path = new Map<string, string>();
  const leaf = items.get(id);
  const group = leaf ? undefined : Array.from(items.values()).find(item => item.groups?.includes(id));
  let item = leaf || group;
  while (item?.content && !path.has(item.id)) {
    if (item !== group) path.set(item.id, labels[item.content.kind]);
    const groups = item.groups ?? [];
    const end = item === group ? groups.indexOf(id) + 1 : groups.length;
    for (let i = end - 1; i >= 0; i--) path.set(groups[i], STRINGS.animation.group);
    item = item.frame ? items.get(item.frame) : undefined;
  }
  return [...path].reverse();
}

export function targetMembers(items: Map<string, Item>, id: string) {
  if (items.has(id)) return [id];
  return Array.from(items.values()).filter(item => item.groups?.includes(id)).map(item => item.id);
}
