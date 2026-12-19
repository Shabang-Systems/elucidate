import type { Scene } from "../scene";
import { effectGroups, type FlightLayer } from "./flight";
import { inheritVisibility, slideTracks } from "./pose-tracks";
import type { Cursor } from "./studio";
import { intervalSteps, linkTiming, playbackDuration } from "./timing";

export function intervalMotion(base: Scene, cursor: Cursor, items: FlightLayer[], positions?: Record<string, string>) {
  const id = base.animation?.sequences[cursor.owner]?.[cursor.index - 1]?.id;
  const transition = base.animation?.transitions[id ?? cursor.owner];
  const timings = new Map(items.map(item => [item.id, linkTiming(transition, item.id)]));
  const changes = { ...transition?.changes };
  const morphs = [...(transition?.morphs ?? [])];
  const steps = intervalSteps(base, cursor);
  const duration = Math.max(0, ...steps.map(playbackDuration));
  for (const step of steps) {
    if (step === transition) continue;
    for (const id of [...Object.keys(step.changes), ...step.morphs.map(m => m.to)]) {
      timings.set(id, linkTiming(step, id));
    }
    Object.assign(changes, step.changes);
    morphs.push(...step.morphs);
  }
  const reversing = new Set<string>();
  const frameVisibility = new Map<string, string>();
  // Frame membership is in parent-first order. Inherit only visibility and
  // its clock, never the frame's position, paint or unrelated motion.
  for (const { id } of items) {
    const frame = base.objects[id]?.frame;
    if (!frame) continue;
    const source = frameVisibility.get(frame) ?? frame;
    const parent = changes[source];
    if (parent?.show === undefined) continue;
    if (parent.show && timings.get(source)?.autoReverse) reversing.add(source);
    frameVisibility.set(source, source);
    if (changes[id]?.show !== undefined) continue;
    frameVisibility.set(id, source);
    if (changes[id]) continue;
    const { show, appear, disappear, unlinked } = parent;
    const timing = timings.get(source);
    if (!timing) continue;
    changes[id] = { show, appear, disappear, timing, unlinked };
    timings.set(id, timing);
  }
  // A reversing entrance has two hidden endpoints. Lift just the entering
  // frames before inheriting visibility, once per cue, to recover the child mask.
  const turnVisibility = new Map<string, boolean>();
  if (reversing.size) {
    const pose = slideTracks(base, cursor, positions)();
    for (const frame of reversing) pose.objects[frame] = { ...pose.objects[frame], show:true };
    const visible = inheritVisibility(pose);
    for (const [id, frame] of frameVisibility) {
      if (reversing.has(frame)) turnVisibility.set(id, visible.objects[id].show !== false);
    }
  }
  return { changes, morphs, timings, duration, frameVisibility, turnVisibility, flights: effectGroups(items, changes, "flight"),
    emphasisGroups: effectGroups(items, changes, "emphasis") };
}
