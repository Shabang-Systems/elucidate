import { equivalent } from "../equivalent";
import { effectGroups, type FlightLayer } from "./flight";
import type { SlideLink, Timing, Transition } from "../animation";
import type { Scene } from "../scene";
import type { Cursor } from "./studio";

export function linkTiming(step: Transition | undefined, id: string): Timing {
  const patch = step?.changes[id];
  const duration = patch?.timing?.duration ?? step?.duration ?? 0.6;
  if (patch?.unlinked || (duration === 0 && !patch?.timing?.offset)) return { ease: "cut", duration: 0 };
  if (patch?.timing) return { duration, ...patch.timing };
  if (step?.ease) return { duration, ease: step.ease, curve: step.curve };
  const visibility = !patch || Object.keys(patch).every(k => ["opacity", "show", "paragraphs"].includes(k));
  return { duration, ease: visibility && !step?.morphs.some(m => m.to === id) ? "cut" : "ease" };
}

// The slide owns the default clock for its incoming objects. Explicit
// per-object timings continue to override that clock.
export function setLinkTiming(step: Transition, id: string, timing: Timing, slide?: string, members?: string[]) {
  // A group may use separate shapes for its background and label.
  // Keep synchronized tracks together until the user enters the group.
  const change = step.changes[id];
  const original = change?.timing;
  if (original && members && (original.blinks !== undefined || change.stretch || original.spin || change.motion ||
      (original.offset !== timing.offset && (change.appear || change.disappear)))) {
    for (const key of members) {
      const sibling = step.changes[key];
      if (sibling && !!change.stretch === !!sibling.stretch && !!change.motion === !!sibling.motion &&
          sibling.appear === change.appear && sibling.disappear === change.disappear &&
          equivalent(sibling.timing, original)) sibling.timing = { ...timing };
    }
  }
  (step.changes[id] ??= {}).timing = timing;
  if (id !== slide) return;
  step.ease = timing.ease;
  step.duration = timing.ease === "cut" ? 0 : timing.duration ?? 0.6;
  if (timing.curve) step.curve = timing.curve;
  else delete step.curve;
}

export function slideEffect(route: SlideLink, step?: Transition) {
  return route.effect?.kind ?? (route.stagedFade || step?.morphs.length ? "morph"
    : linkTiming(step, route.to).ease === "cut" ? "cut" : "fade");
}

// Page effects suspend object clocks without destroying authored matches.
export function slideDuration(route: SlideLink, step?: Transition) {
  if (!step) return 0;
  if (slideEffect(route, step) === "morph") return playbackDuration(step);
  const clock = linkTiming(step, route.to);
  return (clock.offset ?? 0) + (clock.ease === "cut" ? 0 : clock.duration ?? step.duration);
}

export function playbackDuration(step?: Transition) {
  if (!step) return 0;
  let span = 0;
  for (const id of [...Object.keys(step.changes), ...step.morphs.map(m => m.to)]) {
    const patch = step.changes[id];
    for (const timing of [linkTiming(step, id), !patch?.unlinked && patch?.emphasisTiming, !patch?.unlinked && patch?.rotationTiming]) {
      if (timing) span = Math.max(span, (timing.offset ?? 0) + (timing.ease === "cut" ? 0 : timing.duration ?? 0.6));
    }
  }
  return span;
}

export function animationScopes(objects: Iterable<{ parent?: string | null; groups?: string[] }>, owner: string) {
  const scopes = new Set([owner]);
  for (const object of objects) {
    const path = object.groups ?? [];
    if (object.parent !== owner && !path.includes(owner)) continue;
    for (const group of path.slice(path.indexOf(owner) + 1)) scopes.add(group);
  }
  return scopes;
}

export function intervalSteps(scene: Scene, { owner, index }: Cursor) {
  const scopes = animationScopes(Object.values(scene.objects), owner);
  const steps: Transition[] = [];
  for (const scope of scopes) {
    const key = scene.animation?.sequences[scope]?.[index - 1]?.id;
    const step = key && scene.animation?.transitions[key];
    if (step) steps.push(step);
  }
  return steps;
}

// Reversals and repeats revisit the starting pose before the clock runs out.
export function emphasisActive(timing: Timing, fraction: number, span: number) {
  if (timing.ease === "cut" || fraction < 0 || fraction >= 1) return false;
  const elapsed = fraction * span - (timing.offset ?? 0);
  return elapsed >= 0 && (timing.duration ?? .6) - elapsed > 1e-9;
}

export function activeOpacity(timing: Timing | undefined, fraction: number, span: number) {
  if (timing?.temporaryOpacity !== undefined && fraction > 0 && emphasisActive(timing, fraction, span)) {
    return timing.temporaryOpacity;
  }
}

export function linkProgress(timing: Timing | undefined, fraction: number, span: number) {
  if (fraction <= 0) return 0;
  const end = timing?.autoReverse ? 0 : 1;
  if (fraction >= 1) return end;
  const local = fraction * span - (timing?.offset ?? 0);
  if (local < 0) return 0;
  if (!timing || timing.ease === "cut" || timing.duration === 0) return span > 0 ? end : 0;
  const elapsed = local / (timing.duration ?? 0.6);
  if (elapsed >= 1) return end;
  const phase = elapsed * (timing.cycles ?? 1) % 1;
  return eased(timing, timing.autoReverse ? 2 * Math.min(phase, 1-phase) : phase);
}

export function eased(t: Timing | undefined, progress: number) {
  if (progress >= 1) return 1;
  if (!t || t.ease === "cut" || progress <= 0) return 0;
  if (t.ease === "ease" && progress === 0.5) return progress;
  if (t.ease === "linear") return progress;
  if (t.ease === "quadratic") return progress < .5 ? 2*progress*progress : 1-2*(1-progress)**2;
  if (t.ease === "glide") {
    // Fit to PowerPoint's normalized travel at 0.5, 0.7 and 2 seconds.
    const travel = progress ** 2 * (10 - 2 * progress);
    const remaining = (1 - progress) ** 2 * (1 + 4 * progress);
    return travel / (travel + remaining);
  }
  if (t.ease === "smooth") {
    const [a, b] = t.ramp ?? [.5, .5];
    const span = 1 - (a + b) / 2;
    const travel = (dt: number, ramp: number) => {
      const u = dt / ramp;
      return dt * u * u * (1 - u / 2) / span;
    };
    if (progress < a) return travel(progress, a);
    if (1 - progress < b) return 1 - travel(1 - progress, b);
    return (progress - a / 2) / span;
  }
  if (t.ease === "spring") return 1 - Math.exp(-7 * progress) * Math.cos(11 * progress);
  const [x1, y1, x2, y2] = t.ease === "bezier" ? t.curve ?? [0.25, 0.1, 0.25, 1] :
    t.ease === "ease-in" ? [0.42, 0, 1, 1] : t.ease === "ease-out" ? [0, 0, 0.58, 1] : [0.42, 0, 0.58, 1];
  const cubic = (a: number, b: number, u: number) =>
    3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (cubic(x1, x2, mid) < progress) lo = mid;
    else hi = mid;
  }
  return cubic(y1, y2, (lo + hi) / 2);
}

export function intervalMotion(base: Scene, cursor: Cursor, items: FlightLayer[]) {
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
  const frameVisibility = new Map<string, string>();
  // Frame membership is in parent-first order. Inherit only visibility and
  // its clock, never the frame's position, paint or unrelated motion.
  for (const { id } of items) {
    const frame = base.objects[id]?.frame;
    if (!frame) continue;
    const source = frameVisibility.get(frame) ?? frame;
    const parent = changes[source];
    if (parent?.show === undefined) continue;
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
  return { changes, morphs, timings, duration, frameVisibility, flights: effectGroups(items, changes, "flight"),
    emphasisGroups: effectGroups(items, changes, "emphasis") };
}
