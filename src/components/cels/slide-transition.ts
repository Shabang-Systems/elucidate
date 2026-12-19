import { resolvedEffect } from "../../api/cels/slide-effect";
import { imageMorphs } from "../../api/cels/image-morphs";
import type { SlideLink, Transition } from "../../api/animation";
import { linkProgress, linkTiming, slideDuration, slideEffect } from "../../api/cels/timing";
import type { Scene } from "../../api/scene";
import { sceneItems } from "../../views/Editor/layout";
import type { Item, SceneTransition } from "../scene";

// Both poses come from one evaluation with the source at its last keyframe
// and the destination at zero. Only the display coordinates are shared.
export function slidePose(scene: Scene, id: string, destination: string, deck = scene): Item[] {
  const surface = scene.slides[destination];
  if (!surface || !scene.slides[id]) return [];
  return sceneItems({
    ...scene, order: [id], objectOrder: scene.objectOrder.filter(key => scene.objects[key].parent === id),
    slides: { [id]: { ...scene.slides[id], x: surface.x, y: surface.y } },
  }, deck).map(item => item.kind === "slide" ? { ...item, id: destination } : { ...item, parent: destination });
}

export function slideTransition(route: SlideLink, step: Transition, before: Item[], after: Item[], progress: number) {
  const duration = slideDuration(route, step);
  const kind = slideEffect(route, step);
  const timings = new Map(after.map(item => [item.id, linkTiming(step, item.id)]));
  const t = Math.max(0, Math.min(1, linkProgress(timings.get(route.to), progress, duration)));
  const visible = new Set([...before, ...after].filter(item => item.show !== false).map(item => item.id));
  const morphs = kind !== "morph" ? [] : step.morphs.filter(m => visible.has(m.from) && visible.has(m.to));
  // A shared image asset keeps its identity even when a slide copy gets new IDs.
  // Reserve authored endpoints first. Repeated images pair in stacking order.
  const clock = timings.get(route.to);
  if (clock && kind === "morph") {
    for (const pair of imageMorphs(step, before, after)) {
      morphs.push(pair);
      if (!step.changes[pair.to]?.timing) timings.set(pair.to, clock);
    }
  }
  const motion: SceneTransition = { before, after, timings, progress, duration, morphs, changes: step.changes };
  const a = before[0], b = after[0];
  if (kind !== "morph") {
    const effect = route.effect && resolvedEffect(route.effect);
    if (effect?.kind === "cut") {
      motion.dissolve = t >= 1 ? 1 : 0;
      motion.blackout = route.throughBlack && t >= .5 && t < 1 ? 1 : 0;
    } else if (effect && kind !== "fade") motion.page = { ...effect, t };
    else if (route.throughBlack) {
      // Swap pages at the single fully black midpoint.
      motion.blackout = Math.sin(Math.PI * t) ** 2;
      motion.dissolve = t < .5 ? 0 : 1;
    } else motion.dissolve = t;
    return { motion, sample: after };
  }
  const background = `color-mix(in srgb, ${a.background ?? "var(--color-slide)"} ${100*(1-t)}%, ${b.background ?? "var(--color-slide)"})`;
  // Only unmatched objects use this envelope. Linked pairs take their
  // individual clocks from motion.timings and the original endpoint poses.
  const staged = route.stagedFade;
  const outgoing = staged ? Math.max(0, 1 - 3*t) : 1-t;
  const incoming = staged ? Math.max(0, 3*t - 2) : t;
  const sample = [
    { ...b, background, opacity: (a.opacity ?? 1)*(1-t) + (b.opacity ?? 1)*t },
    ...before.slice(1).map(item => ({ ...item, opacity: (item.opacity ?? 1)*outgoing })),
    ...after.slice(1).map(item => ({ ...item, opacity: (item.opacity ?? 1)*incoming })),
  ];
  // Linked artwork renders at the destination ID. Interpolate its stack
  // position too, so unequal layer distances cross at different times.
  if (staged && morphs.length) {
    const depth = new Map(before.map((item, index) => [item.id, index]));
    const sources = new Map(morphs.map(pair => [pair.to, pair.from]));
    after.forEach((item, index) => {
      const from = sources.get(item.id);
      const start = from === undefined ? undefined : depth.get(from);
      depth.set(item.id, start === undefined ? index : start + (index - start) * t);
    });
    sample.sort((a, b) => depth.get(a.id)! - depth.get(b.id)!);
  }
  return { motion, sample };
}
