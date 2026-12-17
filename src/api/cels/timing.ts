import type { Timing, Transition } from "../animation";

export function linkTiming(step: Transition | undefined, id: string): Timing {
  const patch = step?.changes[id];
  if (patch?.unlinked) return { ease: "cut" };
  if (patch?.timing) return patch.timing;
  if (step?.ease) return { ease: step.ease, curve: step.curve };
  const visibility = !patch || Object.keys(patch).every(k => ["opacity", "show", "paragraphs"].includes(k));
  return { ease: visibility && !step?.morphs.some(m => m.to === id) ? "cut" : "ease" };
}

export function playbackDuration(step?: Transition) {
  if (!step) return 0;
  const ids = new Set([...Object.keys(step.changes), ...step.morphs.map(m => m.to)]);
  return !ids.size || [...ids].some(id => linkTiming(step, id).ease !== "cut") ? step.duration : 0;
}

export function eased(t: Timing | undefined, progress: number) {
  if (progress >= 1) return 1;
  if (!t || t.ease === "cut" || progress <= 0) return 0;
  if (t.ease === "ease" && progress === 0.5) return progress;
  if (t.ease === "linear") return progress;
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
