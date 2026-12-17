import { connections, type Animation, type Pin } from "../animation";
import type { Scene } from "../scene";
import { field, properties } from "./values";

// Check the whole inherited interval. Adding a driver today must not
// invalidate a later keyframe that already supplies one.
export function propertyLink(data: Animation, index: number, objects: Scene["objects"], from: Pin, to: Pin) {
  if (from.owner !== to.owner || !objects[from.object] || !objects[to.object]) return;
  const a = field(properties(objects[from.object]), from.property);
  const b = field(properties(objects[to.object]), to.property);
  const numeric = typeof a === "number" && typeof b === "number";
  const colors = [a,b].every(v => typeof v === "string" && /^#[0-9a-f]{6,8}$/i.test(v));
  if (!numeric && !colors && (a === undefined || from.property !== to.property || typeof a !== typeof b)) return;
  for (let i = index; i <= (data.sequences[from.owner]?.length ?? 0); i++) {
    const drivers = new Map(connections(data, from.owner, i).map(link =>
      [link.target + ":" + (link.targetProperty ?? link.property), link.source + ":" + link.property]));
    const target = to.object + ":" + to.property;
    if (drivers.has(target)) return;
    let source: string | undefined = from.object + ":" + from.property;
    for (let depth = 0; source && depth <= drivers.size; depth++) {
      if (source === target) return;
      source = drivers.get(source);
    }
  }
  return { id: crypto.randomUUID(), source: from.object, property: from.property,
    target: to.object, targetProperty: to.property, offset: numeric ? b - a : 0 };
}
