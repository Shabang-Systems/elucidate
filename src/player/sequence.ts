import { routeMarkers } from "../api/slide-route";
import { intervalSteps, playbackDuration, slideDuration } from "../api/cels/timing";
import type { Cursor } from "../api/cels/studio";
import type { Scene } from "../api/scene";

export type Cue = Cursor & { link?: string; delay: number; automatic: boolean; duration: number };

type PlaybackDeck = Scene & { cues?: Record<string, Cue[][]> };

// RAF timestamps and performance.now share a time origin. Keeping the end
// time fixed carries a late tick through automatic transitions without drift.
export function cueProgress(cue: Cue, end: number, time: number) {
  // Adding durations and computing a refresh timestamp separately can
  // put the same boundary a fraction of a nanosecond apart.
  if (end - time <= 1e-6) return 1;
  if (!cue.duration) return 0;
  return Math.max(0, 1 - (end - time) / (cue.duration * 1000));
}

// A link and a direct jump can arrive at the same settled pose.
export function samePose(a: Cursor, b: Cursor) {
  return a.owner === b.owner && a.index === b.index;
}

export function buildsLeft(deck: PlaybackDeck, current: Cursor) {
  const count = deck.cues ? deck.cues[current.owner].length - 1 : deck.animation?.sequences[current.owner]?.length ?? 0;
  return Math.max(0, count - current.index);
}

export function beginning(deck: Scene): Cue {
  const { start } = routeMarkers(deck.order, deck.animation);
  return { owner: start, index: 0, delay: 0, duration: 0, automatic: false };
}

// Compile navigation while the group tracks and object clocks are still
// available. The standalone player navigates the captured frames by cue.
export function recordedDeck(source: Scene): PlaybackDeck {
  const { order, animation } = source;
  const slides: Scene["slides"] = {};
  const cues: Record<string, Cue[][]> = {};
  for (const owner of order) {
    const { x, y, width, height, name, notes } = source.slides[owner];
    slides[owner] = { x, y, width, height, name, notes, children: [] };
    const length = buildsLeft(source, { owner, index: 0 }) + 1;
    cues[owner] = Array.from({ length }, (_, index) => successors(source, { owner, index }));
  }
  return { order, slides, cues, objects: {}, objectOrder: [], animation: animation && {
    ...routeMarkers(order, animation), endDelays: animation.endDelays, slideLinks: animation.slideLinks,
    sequences: {}, transitions: {}, handles: [], introduced: {},
  } };
}

// A route belongs to the interval entering its destination. Within a slide
// the final keyframe always precedes the outgoing route, including at End.
export function successors(deck: PlaybackDeck, current: Cursor): Cue[] {
  const { owner, index } = current;
  if (deck.cues) return deck.cues[owner]?.[index] ?? [];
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
      automatic: route.automatic, duration: slideDuration(route, data?.transitions[link]) }));
  const next = deck.order[deck.order.indexOf(owner) + 1];
  return next ? [{ ...beginning(deck), owner: next }] : [];
}

// Preview can open mid-route. Find the shortest path in slide order, then
// include the builds along it without playing or scheduling any of them.
export function previewHistory(deck: Scene, start?: string | null): Cue[] {
  const first = beginning(deck);
  if (!start || start === first.owner || !deck.slides[start]) return [first];
  const previous = new Map<string, string>([[first.owner, first.owner]]);
  const last = (owner: string) => buildsLeft(deck, { owner, index: 0 });
  for (const owner of previous.keys()) {
    if (previous.has(start)) break;
    for (const cue of successors(deck, { owner, index:last(owner) })) {
      if (!previous.has(cue.owner)) previous.set(cue.owner, owner);
    }
  }
  const history = [{ ...first, owner:start }];
  let owner = start;
  while (owner !== first.owner && previous.has(owner) && history.length < 4096) {
    owner = previous.get(owner)!;
    for (let index = last(owner); index >= 0 && history.length < 4096; index--) {
      history.push({ ...first, owner, index });
    }
  }
  return history.reverse();
}
