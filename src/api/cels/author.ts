import { splitFade, splitInk, splitMovement } from "./split-movement";
import { groupWaypoints } from "./group-motion";
import { equivalent } from "../equivalent";
import { entrance, type Timing, type Animation, type Change, type Transition } from "../animation";
import type { Scene } from "../scene";
import { linkProgress, linkTiming, playbackDuration, textFadeProgress } from "./timing";
import { slideTracks } from "./pose-tracks";
import { changedFields, mergeFields, properties } from "./values";

export function insertCel(data: Animation, owner: string, index: number, automatic = false, id: string = crypto.randomUUID()) {
  const frames = data.sequences[owner] ??= [];
  frames.splice(index, 0, { id, automatic, name: "", delay: 0 });
  return entrance(data, id);
}

export function removeCel(data: Animation, owner: string, index: number, base: Scene) {
  const frames = data.sequences[owner];
  if (!frames?.[Math.max(0, index - 1)] || index < 0) return;
  if (index === 0) {
    // Keep the settled pose, including consumed morph sources and returned
    // emphasis effects. Incoming clocks have no purpose on an opening pose.
    const pose = slideTracks({ ...base, animation: data }, { owner, index: 1 })();
    const opening = entrance(data, owner);
    const first = data.transitions[frames[0].id];
    for (const id of pose.objectOrder) {
      if (data.introduced[id] && data.introduced[id] !== frames[0].id) continue;
      const delta = changedFields(properties(base.objects[id]), properties(pose.objects[id]));
      if (Object.keys(delta).length) opening.changes[id] = delta;
      else delete opening.changes[id];
    }
    if (pose.slides[owner]) {
      const delta = changedFields({ opacity: 1, ...base.slides[owner] }, pose.slides[owner]);
      if (Object.keys(delta).length) opening.changes[owner] = delta;
      else delete opening.changes[owner];
    }
    for (const [id, patch] of Object.entries(first?.changes ?? {})) {
      if (patch.widget) opening.changes[id] = mergeFields(opening.changes[id] ?? {}, patch);
    }
    const disabled = new Set(first?.disconnect);
    opening.connect = opening.connect.filter(c => !disabled.has(c.id)).concat(first?.connect ?? []);
    if (first) first.connect = [];
    index = 1;
  }
  const [old] = frames.splice(index - 1, 1);
  const previous = frames[index - 2]?.id;
  for (const [id, start] of Object.entries(data.introduced)) {
    if (start !== old.id) continue;
    if (previous) data.introduced[id] = previous;
    else delete data.introduced[id];
  }
  for (const handle of data.handles) if (handle.start === old.id) handle.start = previous ?? owner;
  const removed = new Set(data.transitions[old.id]?.connect.map(c => c.id));
  delete data.transitions[old.id];
  for (const t of Object.values(data.transitions)) t.disconnect = t.disconnect.filter(id => !removed.has(id));
  if (!frames.length) delete data.sequences[owner];
}

// Split the incoming interval. Its original trigger stays on the first piece.
export function splitCel(data: Animation, owner: string, index: number, p: number, before: Scene, middle: Scene) {
  const frames = data.sequences[owner], destination = frames[index - 1];
  const end = entrance(data, destination.id);
  const start = insertCel(data, owner, index - 1, destination.automatic);
  const frame = frames[index - 1];
  frame.delay = destination.delay;
  destination.delay = 0;
  destination.automatic = true;
  const span = playbackDuration(end), split = span * p;
  const waypoints = groupWaypoints(before.objects, end, split, span);
  start.duration = end.duration * p;
  const remaining = end.duration - start.duration;
  start.ease = end.ease;
  start.curve = end.curve;
  for (const id of [...before.order, ...before.objectOrder]) {
    const a = before.objects[id] ?? before.slides[id], b = middle.objects[id] ?? middle.slides[id];
    if (!b || data.introduced[id] === destination.id) continue;
    const timing = linkTiming(end, id);
    const patch = end.changes[id];
    const moving = patch?.motion || patch?.timing?.spin || patch?.rotationTiming;
    const fading = (patch?.show !== undefined || patch?.opacity !== undefined || patch?.paragraphs) &&
      before.objects[id] && !end.morphs.some(m => m.to === id || m.from === id);
    if (moving || fading) {
      const waypoint = waypoints.get(id);
      const rotation = before.objects[id]?.groups?.length && !waypoint ? undefined : before.objects[id]?.rotation ?? 0;
      const parts = moving
        ? splitMovement({ x: a.x, y: a.y, rotation }, patch, timing, split, waypoint)
        : splitFade(before.objects[id], patch, timing, split);
      if (parts) {
        start.changes[id] = parts.first;
        end.changes[id] = parts.second;
        continue;
      }
    }
    const delta = changedFields(a, b);
    // The middle pose already holds each letter's sampled ink. Keep the
    // original stagger even if the cut falls before the first visible change.
    if (patch && timing.textSteps) {
      const parts = splitInk(patch, timing, split, delta);
      if (parts) {
        start.changes[id] = parts.first;
        end.changes[id] = parts.second;
        continue;
      }
    }
    if (Object.keys(delta).length) {
      const duration = timing.duration ?? 0;
      start.changes[id] = { ...delta, timing: { ...timing, duration: Math.min(split, duration) } };
      if (end.changes[id]) end.changes[id].timing = { ...timing, duration: Math.max(0, duration - split) };
    }
  }
  end.duration = remaining;
}

function setVisibility(change: Change, show: boolean) {
  change.show = show;
  delete change.timing?.textSteps?.fadeRange;
}

// Rewrite only the authored visibility values, beginning at the object's
// introduction. Design edits must never create an earlier entrance.
export function showThroughout(data: Animation, owner: string, ids: string[], show: boolean) {
  const keys = [owner, ...(data.sequences[owner] ?? []).map(frame => frame.id)];
  for (const id of ids) {
    const birth = data.introduced[id] ?? owner;
    const first = keys.indexOf(birth);
    if (first < 0) continue;
    const { changes } = entrance(data, birth);
    setVisibility(changes[id] ??= {}, show);
    for (const key of keys.slice(first + 1)) {
      const step = data.transitions[key];
      if (!step) continue;
      const patch = step.changes[id];
      if (patch?.show !== undefined) setVisibility(patch, show);
      else if (!show && step.morphs.some(m => m.to === id && m.from !== id)) (step.changes[id] ??= {}).show = false;
    }
  }
}

export function showAt(data: Animation, owner: string, index: number, ids: string[], show: boolean, introduce = false) {
  const frames = data.sequences[owner] ?? [];
  const keys = [owner, ...frames.slice(0, index).map(f => f.id)];
  for (const id of ids) {
    const first = data.introduced[id] ? keys.indexOf(data.introduced[id]) : 0;
    if (first < 0) continue;
    for (const key of introduce ? keys.slice(first) : [keys[index]]) {
      const { changes } = entrance(data, key);
      setVisibility(changes[id] ??= {}, key === keys[index] && (introduce || show));
    }
  }
}

// A flat group's Hide touches only the members still visible. Restore the
// most recent set hidden together, leaving earlier independent hides alone.
export function showGroupAt(data: Animation, owner: string, index: number, ids: string[], show: boolean) {
  const keys = [owner, ...(data.sequences[owner] ?? []).slice(0, index).map(frame => frame.id)];
  const hidden = hiddenObjects(data, owner, index);
  if (!show) {
    showAt(data, owner, index, ids.filter(id => !hidden.has(id)), false);
    return;
  }
  for (const key of keys.reverse()) {
    const step = data.transitions[key];
    const restore = ids.filter(id => hidden.has(id) && step?.changes[id]?.show === false);
    if (restore.length) {
      showAt(data, owner, index, restore, true);
      return;
    }
  }
}

// Only an authored Hide should leave an outline. Objects awaiting their
// introduction and consumed morph sources also sample as invisible.
export function hiddenObjects(data: Animation, owner: string, index: number) {
  const hidden = new Set<string>();
  const keys = [owner, ...(data.sequences[owner] ?? []).slice(0, index).map(frame => frame.id)];
  for (const key of keys) {
    const step = data.transitions[key];
    if (!step) continue;
    for (const [id, change] of Object.entries(step.changes)) {
      if (change.show === undefined) continue;
      const phase = linkProgress(change.timing, 1, 1);
      const fade = textFadeProgress(change, phase, !hidden.has(id));
      if (fade === undefined && phase === 0 && change.timing?.autoReverse && !change.unlinked) continue;
      if (fade !== undefined ? fade === 0 : !change.show) hidden.add(id);
      else hidden.delete(id);
    }
    for (const morph of step.morphs) {
      if (morph.from === morph.to) continue;
      if (!morph.copy) hidden.delete(morph.from);
      if (step.changes[morph.to]?.show !== false) hidden.delete(morph.to);
    }
  }
  return hidden;
}

export function toggleParagraph(weights: number[] | undefined, count: number, index: number) {
  return Array.from({ length: count }, (_, i) =>
    i === index ? Number(weights?.[i] === 0) : weights?.[i] ?? 1);
}

export type Modify = (action: (data: Animation, t: Transition, id: string) => void) => void;
export type SetChange = (id: string, change: Change) => void;

// Only the active side of a visibility change may start its clock.
// A grouped shape and label can share the same entrance or exit.
export function setAppearance(step: Transition, id: string, side: "appear" | "disappear", effect: string, members?: string[]) {
  const patch = step.changes[id] ??= {};
  const active = patch.show === (side === "appear") || !!patch.paragraphs;
  const timing = linkTiming(step, id);
  const keys = active && members?.includes(id) ? members.filter(key => equivalent(step.changes[key], patch)) : [id];
  for (const key of keys) {
    const change = step.changes[key];
    change[side] = effect;
    if (active && effect !== "fade") delete change.timing?.textSteps?.fadeRange;
    if (!active || timing.ease !== "cut" || effect === "instant") continue;
    const duration = timing.duration && timing.duration > .001 ? timing.duration : .6;
    change.timing = { ...timing, ease: "linear", duration };
  }
}

export const emphasisKinds = ["hue", "temporaryOpacity", "blinks"] as const;
export type Emphasis = typeof emphasisKinds[number];

export function emphasisKind(timing?: Timing) {
  return emphasisKinds.find(key => timing?.[key] !== undefined);
}

export function setEmphasis(step: Transition, id: string, key?: Emphasis, value?: number, separate = !!step.changes[id]?.emphasisTiming) {
  const patch = step.changes[id];
  if (!key || value === undefined) {
    if (patch?.emphasisTiming) {
      delete patch.emphasisTiming;
      return;
    }
    if (!patch?.timing) return;
    for (const field of emphasisKinds) delete patch.timing[field];
    delete patch.timing.absoluteOpacity;
    if (Object.keys(patch).length === 1 && !step.morphs.some(m => m.to === id)) delete step.changes[id];
    return;
  }
  const base = patch?.timing ?? linkTiming(step, id);
  const { hue, temporaryOpacity, blinks, absoluteOpacity, ...shared } = base;
  const absolute = patch?.emphasisTiming?.absoluteOpacity ?? absoluteOpacity;
  const timing: Timing = separate ? { ...(patch?.emphasisTiming ?? shared) } : shared;
  if (separate) {
    for (const field of emphasisKinds) delete timing[field];
    delete timing.spin;
    delete timing.rgb;
    delete timing.flash;
  }
  if (key === "temporaryOpacity" && absolute) timing.absoluteOpacity = true;
  else delete timing.absoluteOpacity;
  if (timing.ease === "cut") timing.ease = "linear";
  if (!timing.duration) timing.duration = .6;
  const change = step.changes[id] ??= {};
  delete change.unlinked;
  if (separate) {
    change.timing = shared;
    change.emphasisTiming = { ...timing, [key]: value };
  } else {
    delete change.emphasisTiming;
    change.timing = { ...timing, [key]: value };
  }
}
