import { connections, type Animation, type Connection } from "../animation";
import type { Point, Scene } from "../scene";
import { shortestTurn } from "../morph/contour";
import { solveWidgets } from "./solve";
import { polar, type Widget } from "./widgets";

// Walk back to the single authored channel, even when grabbing a follower.
export function driveField(
  points: Map<string, Widget>,
  links: Connection[],
  id: string,
  field: string,
  n: number,
) {
  for (let depth = 0; depth <= links.length; depth++) {
    const link = links.find(
      (l) => l.factor !== undefined && l.target === id && (l.targetProperty ?? l.property) === field,
    );
    if (!link) {
      const widget = points.get(id);
      if (!widget || !Number.isFinite(n)) return;
      const bounded = links.some((l) => l.source === id && l.property === field && l.factor !== undefined);
      const min = Number(
        bounded && widget.minimum != null ? widget.minimum : field === "distance" ? 0 : -Infinity,
      );
      const max = Number(bounded && widget.maximum != null ? widget.maximum : Infinity);
      return {
        id,
        value: { ...widget, [field]: Math.max(min, Math.min(max, n)), locks: { ...widget.locks, [field]: true } },
      };
    }
    n = (n - link.offset) / link.factor!;
    id = link.source;
    field = link.property;
  }
}

export function driveObject(
  data: Animation,
  owner: string,
  index: number,
  objects: Scene["objects"],
  subject: { object: string } | { handle: string },
  start: Point,
  delta: Point,
) {
  const links = connections(data, owner, index).filter((l) => l.factor !== undefined);
  if (!links.length) return;
  const points = solveWidgets(data, owner, index, { ...objects });
  const attached = new Set(
    "handle" in subject
      ? [subject.handle]
      : [...points].filter(([, p]) => p.object === subject.object).map(([id]) => id),
  );
  for (const p of points.values()) {
    if (!p.a || !p.b || !p.locks.distance || p.distance !== 0) continue;
    if (attached.has(p.a)) attached.add(p.b);
    if (attached.has(p.b)) attached.add(p.a);
  }
  for (const link of links)
    for (const [id, field] of [
      [link.source, link.property],
      [link.target, link.targetProperty ?? link.property],
    ]) {
      const m = points.get(id);
      if (!m?.b || !attached.has(m.b)) continue;
      const pivot = points.get(m.a!);
      if (!pivot) continue;
      const angle = (m.angle! * Math.PI) / 180;
      const n =
        field === "distance"
          ? m.distance! + delta.x * Math.cos(angle) + delta.y * Math.sin(angle)
          : m.angle! +
            shortestTurn(
              polar(pivot, start).angle,
              polar(pivot, { x: start.x + delta.x, y: start.y + delta.y }).angle,
            );
      return driveField(points, links, id, field, n);
    }
}
