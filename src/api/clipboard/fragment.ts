import { emptyAnimation, type Animation } from "../animation";
import { copyTracks } from "../cels/copy-tracks";
import { subtree } from "../frame";
import { groupBounds } from "../pivot";
import type { Point, Scene } from "../scene";

export type ClipboardFragment = Scene & { sourceSlide?: Point };

const origin = { x: 0, y: 0 };

// Animate in slide coordinates. Detached roots and their group timelines
// cross that boundary twice, on the way to world space and back.
function translateTracks(data: Animation, offsets: Map<string, Point>) {
  for (const [owner, offset] of offsets) {
    if (!offset.x && !offset.y) continue;
    for (const key of [owner, ...(data.sequences[owner] ?? []).map(f => f.id)]) {
      for (const [id, patch] of Object.entries(data.transitions[key]?.changes ?? {})) {
        const delta = offsets.get(id) ?? offset;
        if (typeof patch.x === "number") patch.x += delta.x;
        if (typeof patch.y === "number") patch.y += delta.y;
      }
    }
  }
}

// Filter on both sides of the clipboard boundary. A pasted fragment can
// come from another document or application, including an older editor.
function internalTracks(data: Animation, fragment: Scene) {
  const owners = new Set([...fragment.order, ...fragment.objectOrder]);
  for (const id of fragment.objectOrder) for (const group of fragment.objects[id].groups ?? []) owners.add(group);
  const tracks = structuredClone(emptyAnimation);
  const keys = new Set(owners);
  for (const [id, frames] of Object.entries(data.sequences)) if (owners.has(id)) {
    tracks.sequences[id] = frames;
    for (const frame of frames) keys.add(frame.id);
  }
  for (const [id, link] of Object.entries(data.slideLinks ?? {})) {
    if (!fragment.slides[link.from] || !fragment.slides[link.to]) continue;
    (tracks.slideLinks ??= {})[id] = link;
    keys.add(id);
  }
  for (const [id, key] of Object.entries(data.introduced)) {
    if (owners.has(id) && keys.has(key)) tracks.introduced[id] = key;
  }
  tracks.handles = data.handles.filter(h => owners.has(h.owner) && owners.has(h.object) && keys.has(h.start));
  const steps = Object.entries(data.transitions).filter(([key]) => keys.has(key));
  const targets = new Set(owners);
  for (const [, step] of steps) for (const [id, change] of Object.entries(step.changes)) {
    if (change.widget === "handle" && (!change.object || owners.has(String(change.object)))) targets.add(id);
  }
  for (const [, step] of steps) for (const [id, change] of Object.entries(step.changes)) {
    if (change.widget === "measure" && targets.has(String(change.a)) && targets.has(String(change.b))) targets.add(id);
  }
  const wires = new Set<string>();
  for (const [key, step] of steps) {
    const connect = step.connect.filter(c => targets.has(c.source) && targets.has(c.target));
    for (const c of connect) wires.add(c.id);
    tracks.transitions[key] = { ...step, connect,
      changes: Object.fromEntries(Object.entries(step.changes).filter(([id]) => targets.has(id))),
      morphs: step.morphs.filter(m => owners.has(m.from) && owners.has(m.to)),
    };
  }
  for (const step of Object.values(tracks.transitions)) step.disconnect = step.disconnect.filter(id => wires.has(id));
  return tracks;
}

export function captureFragment(scene: Scene, ids: string[]): ClipboardFragment {
  const selected = new Set(ids);
  const members = scene.objectOrder.filter(id => scene.objects[id].groups?.some(g => selected.has(g)));
  const included = subtree(scene, [...ids, ...members]);
  const order = scene.order.filter(id => included.has(id));
  const objectOrder = scene.objectOrder.filter(id => included.has(id));
  const fragment: ClipboardFragment = { order, slides: {}, objectOrder, objects: {} };
  const parent = scene.objects[objectOrder[0]]?.parent;
  if (!order.length && parent && objectOrder.every(id => scene.objects[id].parent === parent)) {
    const { x, y } = scene.slides[parent];
    fragment.sourceSlide = { x, y };
  }
  for (const id of order) fragment.slides[id] = { ...scene.slides[id], children: [] };

  // A selection inside an entered group must not recreate a partial parent.
  const partial = new Set<string>();
  for (const id of scene.objectOrder) if (!included.has(id)) {
    for (const group of scene.objects[id].groups ?? []) partial.add(group);
  }
  const offsets = new Map<string, Point>();
  for (const id of objectOrder) {
    const item = fragment.objects[id] = { ...scene.objects[id] };
    if (item.parent && fragment.slides[item.parent]) fragment.slides[item.parent].children.push(id);
    else if (item.parent) {
      const base = scene.slides[item.parent];
      offsets.set(id, base);
      item.x += base.x;
      item.y += base.y;
      item.parent = null;
    }
    if (item.frame && !included.has(item.frame)) {
      delete item.frame;
      delete item.sizing;
    }
    if (item.groups) item.groups = item.groups.filter(group => !partial.has(group));
    for (const group of item.groups ?? []) {
      offsets.set(group, offsets.get(id) ?? origin);
    }
  }
  if (scene.animation) fragment.animation = internalTracks(scene.animation, fragment);
  const copy = structuredClone(fragment);
  if (copy.animation) translateTracks(copy.animation, offsets);
  return copy;
}

export function preparePaste(scene: Scene, source: ClipboardFragment, point: Point, parent: string | null, previous?: { source: string; copy: string }) {
  const roots = [...source.order, ...source.objectOrder.filter(id => {
    const o = source.objects[id];
    return !o.parent && !o.frame;
  })];
  const bounds = groupBounds(roots.map(id => source.slides[id] ?? source.objects[id]));
  const fragment: Scene = { order: [], slides: {}, objectOrder: [], objects: {} };
  if (!bounds) return { fragment, ids: [] };
  const slide = parent ? scene.slides[parent] : undefined;
  const anchor = slide && !source.order.length ? source.sourceSlide : undefined;
  const delta = anchor && slide
    ? { x: slide.x - anchor.x, y: slide.y - anchor.y }
    : { x: point.x - bounds.x - bounds.width / 2, y: point.y - bounds.y - bounds.height / 2 };
  // Compare the first root, since a selection's top-left can be empty.
  const first = roots[0];
  const reference = anchor ? source.objects[first] : bounds;
  const repeated = previous?.source === first && scene.objects[previous.copy]?.parent === parent;
  const occupied = new Set<string>();
  if (!anchor || repeated || scene.objects[first]?.parent === parent) {
    const peers = source.order.length ? Object.values(scene.slides) :
      Object.values(scene.objects).filter(o => o.parent === parent);
    for (const other of peers) occupied.add(Math.round(other.x) + "," + Math.round(other.y));
  }
  const left = reference.x + delta.x - (source.order.length ? 0 : slide?.x ?? 0);
  const top = reference.y + delta.y - (source.order.length ? 0 : slide?.y ?? 0);
  let shift = 0;
  while (occupied.has(Math.round(left + shift) + "," + Math.round(top + shift))) shift += 24;
  delta.x += shift;
  delta.y += shift;
  const offset = { x: delta.x - (slide?.x ?? 0), y: delta.y - (slide?.y ?? 0) };
  const ids = new Map<string, string>();
  const fresh = (id: string) => {
    if (!ids.has(id)) ids.set(id, crypto.randomUUID());
    return ids.get(id)!;
  };
  const offsets = new Map<string, Point>();
  fragment.order = source.order.map(fresh);
  fragment.objectOrder = source.objectOrder.map(fresh);
  for (const id of source.order) {
    const s = source.slides[id];
    fragment.slides[fresh(id)] = { ...s, x: s.x + delta.x, y: s.y + delta.y, children: s.children.map(fresh) };
  }
  for (const id of source.objectOrder) {
    const o = source.objects[id];
    const item = fragment.objects[fresh(id)] = { ...o, groups: o.groups?.map(fresh), frame: o.frame && fresh(o.frame) };
    if (o.parent) item.parent = fresh(o.parent);
    else {
      item.parent = slide ? parent : null;
      item.x += offset.x;
      item.y += offset.y;
      offsets.set(fresh(id), offset);
      for (const group of item.groups ?? []) offsets.set(group, offset);
    }
  }
  if (source.animation) {
    const internal = internalTracks(source.animation, source);
    const tracks = structuredClone(emptyAnimation);
    for (const [id, link] of Object.entries(internal.slideLinks ?? {})) {
      (tracks.slideLinks ??= {})[fresh(id)] = { ...link, from: fresh(link.from), to: fresh(link.to) };
    }
    copyTracks(internal, tracks, ids);
    translateTracks(tracks, offsets);
    fragment.animation = tracks;
  }
  return { fragment: structuredClone(fragment), ids: roots.map(fresh), previous: { source: first, copy: fresh(first) } };
}

export function applyPaste(scene: Scene, fragment: Scene) {
  scene.alignment = undefined;
  scene.order.push(...fragment.order);
  Object.assign(scene.slides, fragment.slides);
  scene.objectOrder.push(...fragment.objectOrder);
  Object.assign(scene.objects, fragment.objects);
  for (const id of fragment.objectOrder) {
    const parent = fragment.objects[id].parent;
    if (parent && !fragment.slides[parent]) scene.slides[parent].children.push(id);
  }
  const data = fragment.animation;
  if (!data) return;
  const tracks = scene.animation ??= structuredClone(emptyAnimation);
  Object.assign(tracks.sequences, data.sequences);
  Object.assign(tracks.transitions, data.transitions);
  Object.assign(tracks.introduced, data.introduced);
  if (data.slideLinks) Object.assign(tracks.slideLinks ??= {}, data.slideLinks);
  tracks.handles.push(...data.handles);
}
