import type { Item } from "../../components/scene";
import type { Point } from "../scene";
import type { Morph } from "../animation";

export function snapLink(items: Iterable<Item>, pointer: Point, radius: number, skip?: string) {
  let nearest: Item | undefined;
  let distance = radius;
  for (const item of items) {
    if (item.id === skip || item.show === false) continue;
    const angle = (item.rotation ?? 0) * Math.PI / 180;
    const dx = pointer.x - item.x - item.width / 2, dy = pointer.y - item.y - item.height / 2;
    const x = Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle));
    const y = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle));
    const gap = Math.hypot(Math.max(0, x - item.width / 2), Math.max(0, y - item.height / 2));
    if (gap <= distance) { nearest = item; distance = gap; }
  }
  return nearest;
}

export function objectLink(a: Item, b: Item): Morph {
  const text = a.content?.kind === "text", target = b.content?.kind === "text";
  const media = !(a.content?.kind === "html" && b.content?.kind === "html") && [a, b].some(item => item.content?.kind === "image" || item.content?.kind === "svg" || item.content?.kind === "html");
  return { from: a.id, to: b.id, mode: media || text !== target ? "crossfade" : text ? "move" : "morph",
    unit: text && target ? "word" : "textbox", matching: text && target ? "content" : "position" };
}
