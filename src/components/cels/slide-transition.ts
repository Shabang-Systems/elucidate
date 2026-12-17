import type { SlideLink, Transition } from "../../api/animation";
import { linkProgress, linkTiming, playbackDuration } from "../../api/cels/timing";
import type { Scene } from "../../api/scene";
import { sceneItems } from "../../views/Editor/layout";
import type { Item, SceneTransition } from "../scene";

// Both poses come from one evaluation with the source at its last keyframe
// and the destination at zero. Only the display coordinates are shared.
export function slidePose(scene: Scene, id: string, destination: string): Item[] {
  const surface = scene.slides[destination];
  if (!surface || !scene.slides[id]) return [];
  return sceneItems({
    ...scene, order: [id], objectOrder: scene.objectOrder.filter(key => scene.objects[key].parent === id),
    slides: { [id]: { ...scene.slides[id], x: surface.x, y: surface.y } },
  }).map(item => item.kind === "slide" ? { ...item, id: destination } : { ...item, parent: destination });
}

export function slideTransition(route: SlideLink, step: Transition, before: Item[], after: Item[], progress: number) {
  const duration = playbackDuration(step);
  const timings = new Map(after.map(item => [item.id, linkTiming(step, item.id)]));
  const t = linkProgress(timings.get(route.to), progress, duration);
  const visible = new Set([...before, ...after].filter(item => item.show !== false).map(item => item.id));
  const morphs = step.morphs.filter(m => visible.has(m.from) && visible.has(m.to));
  const motion: SceneTransition = { before, after, timings, progress, duration, morphs, changes: step.changes };
  const a = before[0], b = after[0];
  if (!morphs.length && (b.opacity ?? 1) === 1 && Object.keys(step.changes).every(id => id === route.to)) {
    if (route.throughBlack) {
      // PowerPoint holds black for the middle eighth. Ease each page
      // independently so the incoming content never bleeds through.
      const phase = Math.min(1, Math.min(t, 1 - t) * 16 / 7);
      motion.blackout = (1 - Math.cos(Math.PI * phase)) / 2;
      motion.dissolve = t < .5 ? 0 : 1;
    } else motion.dissolve = t;
    return { motion, sample: after };
  }
  const background = `color-mix(in srgb, ${a.background ?? "var(--color-slide)"} ${100*(1-t)}%, ${b.background ?? "var(--color-slide)"})`;
  const sample = [
    { ...b, background, opacity: (a.opacity ?? 1)*(1-t) + (b.opacity ?? 1)*t },
    ...before.slice(1).map(item => ({ ...item, opacity: (item.opacity ?? 1)*(1-t) })),
    ...after.slice(1).map(item => ({ ...item, opacity: (item.opacity ?? 1)*t })),
  ];
  return { motion, sample };
}
