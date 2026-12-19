import { linkProgress } from "../../api/cels/timing";
import type { Box, Reveal } from "../../api/scene";
import type { Item, SceneTransition } from "../scene";

export type RevealRun = {
  item: Item; start: number; end: number; effect: string;
  progress: number; exiting: boolean; page?: Box;
};

// Adjacent layers share one mask. A gap starts another run to preserve paint order.
// Frames own the endpoints too, since children can have independent clocks.
export function collectReveal(runs: RevealRun[], index: number, bounds: Box & { id: string },
  owner: string, transition: SceneTransition | Reveal, exiting: boolean, page?: Box) {
  const last = runs[runs.length-1];
  if (last?.item.id === bounds.id && last.end === index) {
    last.end++;
    return true;
  }
  const { id, x, y, width, height } = bounds;
  const item: Item = { id, kind:"object", x, y, width, height };
  if ("effect" in transition) {
    runs.push({ item, start:index, end:index+1, ...transition, page });
    return true;
  }
  const change = transition.changes[owner];
  const p = change.unlinked ? Number(transition.progress >= 1)
    : linkProgress(transition.timings?.get(owner), transition.progress, transition.duration);
  if (owner !== bounds.id && (p <= 0 || p >= 1)) return false;
  const effect = exiting ? change.disappear : change.appear;
  runs.push({ item, start:index, end:index+1,
    effect:effect ?? "fade", progress:exiting ? 1-p : p, exiting, page });
  return true;
}
