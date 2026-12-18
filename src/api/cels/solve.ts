import { connections, type Animation } from "../animation";
import type { Scene } from "../scene";
import { fitHandles, anchor, polar, widgetsAt, type Widget } from "./widgets";
import { field, assignField, properties, propertyValue } from "./values";

// Browser preview and canvas controls use the same slide-local coordinates as Rust.
export function solveWidgets(data: Animation, owner: string, index: number, objects: Scene["objects"], progress = 1) {
  const widgets = widgetsAt(data, owner, index, progress);
  const step = data.transitions[data.sequences[owner]?.[index - 1]?.id ?? owner];
  const edited = (id: string, path: string) => {
    const patch = step?.changes[id];
    return patch?.widget ? widgets.get(id)?.locks[path] : field(patch, path) !== undefined;
  };
  const pending = connections(data, owner, index).map((link) => {
    const path = link.targetProperty ?? link.property;
    if (link.factor !== undefined || step?.connect.includes(link) || !edited(link.target, path) || edited(link.source, link.property)) return link;
    return {
      ...link,
      source: link.target,
      target: link.source,
      property: path,
      targetProperty: link.property,
      offset: -link.offset,
    };
  });
  // Evaluate each source before its followers, as in Connection::solve.
  const links: typeof pending = [];
  while (pending.length) {
    const ready = pending.findIndex(l => !pending.some(other =>
      other.target === l.source && (other.targetProperty ?? other.property) === l.property));
    if (ready < 0) break;
    links.push(...pending.splice(ready, 1));
  }
  const driven = (id: string, path: string) =>
    links.some((l) => l.target === id && (l.targetProperty ?? l.property) === path);
  const axes = ["x", "y"] as const;
  const moved = (h: Widget, id: string) => {
    const patch = step?.changes[h.object ?? id];
    return !!patch && (patch.x !== undefined || patch.y !== undefined);
  };
  const ordered = [...widgets.keys()].sort();
  // Match Rust's projection order along chains of rigid spans and joins.
  const depth = new Map<string, number>();
  const edges = new Map<string, string[]>();
  for (const [id, h] of widgets) {
    const locked = (key: string) => h.locks[key] || driven(id, key);
    if (locked("x") && locked("y")) depth.set(id, 0);
    if (!h.a || !h.b || !locked("distance") || !(locked("angle") || h.distance === 0)) continue;
    for (const [a, b] of [
      [h.a, h.b],
      [h.b, h.a],
    ]) {
      const neighbors = edges.get(a) ?? [];
      neighbors.push(b);
      edges.set(a, neighbors);
    }
  }
  // Map iteration visits newly appended entries in breadth-first order.
  for (const [id, level] of depth) {
    for (const next of edges.get(id) ?? []) if (!depth.has(next)) depth.set(next, level + 1);
  }
  const attachments = new Map<string, Widget[]>();
  for (const id of ordered) {
    const h = widgets.get(id)!;
    if (!h.object || !objects[h.object]) continue;
    const points = attachments.get(h.object) ?? [];
    points.push(h);
    attachments.set(h.object, points);
  }
  for (let pass = 0; pass < (widgets.size ? 12 : 1); pass++) {
    for (const [id, h] of widgets) {
      const box = h.object && objects[h.object];
      if (!box) continue;
      const point = anchor(box, h.u!, h.v!);
      for (const k of axes) if (!h.locks[k] && !driven(id, k)) h[k] = point[k];
    }
    for (const id of ordered) {
      const m = widgets.get(id)!;
      const a = widgets.get(m.a!),
        b = widgets.get(m.b!);
      if (!a || !b) continue;
      const p = polar(a, b);
      m.x = p.x;
      m.y = p.y;
      if (!m.locks.distance) m.distance = p.distance;
      if (!m.locks.angle) m.angle = p.angle;
    }
    for (const link of links) {
      const source = widgets.get(link.source);
      const value = source ? field(source, link.property)
        : objects[link.source] && propertyValue(objects[link.source], link.property);
      const target = widgets.get(link.target);
      if (value === undefined || (!target && !objects[link.target])) continue;
      const obj = target ?? (objects[link.target] = structuredClone(properties(objects[link.target])));
      assignField(obj, link.targetProperty ?? link.property, typeof value === "number" ? value * (link.factor ?? 1) + link.offset : value);
    }
    let error = 0;
    for (const id of ordered) {
      const m = widgets.get(id)!;
      const a = widgets.get(m.a!),
        b = widgets.get(m.b!);
      if (!a || !b) continue;
      const da = depth.get(m.a!) ?? Infinity,
        db = depth.get(m.b!) ?? Infinity;
      const reverse = db < da || (da === db && moved(b, m.b!) && !moved(a, m.a!));
      const angle = (m.angle! * Math.PI) / 180;
      for (const k of axes) {
        const delta = a[k] + m.distance! * (k === "x" ? Math.cos(angle) : Math.sin(angle)) - b[k];
        const freeA = !a.locks[k] && !driven(m.a!, k);
        const freeB = !b.locks[k] && !driven(m.b!, k);
        if (freeA && (!freeB || reverse)) a[k] -= delta;
        else if (freeB) b[k] += delta;
        error = Math.max(error, Math.abs(delta));
      }
    }
    for (const [id, points] of attachments) {
      const box = objects[id];
      const pose = fitHandles(box, points);
      const delta = Math.max(
        ...(["x", "y", "width", "height", "rotation"] as const).map((k) => Math.abs(pose[k] - (box[k] ?? 0))),
      );
      if (delta < 1e-8) continue;
      objects[id] = { ...box, ...pose };
      error = Math.max(error, delta);
    }
    if (error < 1e-8) break;
  }
  return widgets;
}
