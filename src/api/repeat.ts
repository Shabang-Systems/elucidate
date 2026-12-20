import { groupBounds } from "./pivot";
import type { Item } from "../components/scene";
import type { ObjectStyle } from "./style";

export const defaultRepeat = { repeatCount: 8, repeatX: 50, repeatY: 100 };

// Group membership, rather than paint order, determines the shared pivot.
// Only use a common ancestor when every member has the same repeat settings.
export function radialCopies(items: Item[], preview?: Record<string, ObjectStyle> | null) {
  const copies = new Map<string, { x: number; y: number; count: number }>();
  const paint = (item: Item) => preview?.[item.id] ?? item.style;
  if (!items.some(item => paint(item)?.effect === "repeat")) return copies;
  const groups = new Map<string, Item[]>();
  for (const item of items) for (const id of item.groups ?? []) {
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(item);
  }
  for (const item of items) {
    const style = paint(item);
    if (style?.effect !== "repeat" || copies.has(item.id)) continue;
    const members = item.groups?.map(id => groups.get(id)!).find(group => group.every(member => {
      const other = paint(member);
      return other?.effect === "repeat" && other.repeatCount === style.repeatCount &&
        other.repeatX === style.repeatX && other.repeatY === style.repeatY;
    })) ?? [item];
    const bounds = groupBounds(members)!;
    const pivot = {
      x: bounds.x + bounds.width * (style.repeatX ?? defaultRepeat.repeatX) / 100,
      y: bounds.y + bounds.height * (style.repeatY ?? defaultRepeat.repeatY) / 100,
      count: Math.min(128, Math.max(1, Math.round(style.repeatCount ?? defaultRepeat.repeatCount))),
    };
    for (const member of members) copies.set(member.id, pivot);
  }
  for (const item of items) {
    const inherited = item.frame && copies.get(item.frame);
    if (inherited && !copies.has(item.id)) copies.set(item.id, inherited);
  }
  return copies;
}
