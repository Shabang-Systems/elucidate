import { routeMarkers } from "../api/slide-route";
import { intervalSteps, playbackDuration } from "../api/cels/timing";
import type { Cursor } from "../api/cels/studio";
import type { Scene } from "../api/scene";

export type Cue = Cursor & { link?: string; delay: number; automatic: boolean; duration: number };

// RAF timestamps and performance.now share a time origin. Keeping the end
// time fixed carries a late tick through automatic transitions without drift.
export function cueProgress(cue: Cue, end: number, time: number) {
  if (time >= end) return 1;
  if (!cue.duration) return 0;
  return Math.max(0, 1 - (end - time) / (cue.duration * 1000));
}

export function beginning(deck: Scene): Cue {
  const { start } = routeMarkers(deck.order, deck.animation);
  return { owner: start, index: 0, delay: 0, duration: 0, automatic: false };
}

// A route belongs to the interval entering its destination. Within a slide
// the final keyframe always precedes the outgoing route, including at End.
export function successors(deck: Scene, current: Cursor): Cue[] {
  const { owner, index } = current;
  const data = deck.animation;
  const frame = data?.sequences[owner]?.[index];
  if (frame) {
    const at = { owner, index: index + 1 };
    const duration = Math.max(0, ...intervalSteps(deck, at).map(playbackDuration));
    return [{ ...at, duration, delay: frame.delay, automatic: frame.automatic }];
  }
  if (routeMarkers(deck.order, data).ends.includes(owner)) return [];
  const links = Object.entries(data?.slideLinks ?? {});
  if (links.length) return links.filter(([, route]) => route.from === owner && deck.slides[route.to])
    .sort(([, a], [, b]) => deck.order.indexOf(a.to) - deck.order.indexOf(b.to))
    .map(([link, route]) => ({ link, owner: route.to, index: 0, delay: route.delay,
      automatic: route.automatic, duration: playbackDuration(data?.transitions[link]) }));
  const next = deck.order[deck.order.indexOf(owner) + 1];
  return next ? [{ ...beginning(deck), owner: next }] : [];
}
