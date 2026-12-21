import { createContext } from "react";
import type { Scene } from "../../api/scene";
import { beginning, buildsLeft, successors, type Cue } from "../sequence";

// Long paths and styles can reference the film's shared values by index.
export type FrameAttributes = Record<string, string | number> & { id?: string; href?: string };

export type Artwork = string | {
  tag: string;
  svg: boolean;
  attrs: FrameAttributes;
  children: number[];
  page?: number;
  styles?: [number, string][];
};

export type Film = {
  nodes: Artwork[];
  values: string[];
  clips: Record<string, number[]>;
  images: string[];
  pages: string[];
  fonts?: { family: string; weight: string; style: string; url: string }[];
};

export type Projector = {
  frame: number;
  film: Film;
  originals: string[];
  screens: Set<(progress: number) => void>;
  pictures: HTMLImageElement[];
};
export const Recorded = createContext<Projector | null>(null);

export function clipKey({ owner, index, link }: Cue) {
  return link ? "link/" + link : owner + "/" + index;
}

export function frameIndex(length: number, progress: number) {
  if (length <= 1 || progress >= 1) return length - 1;
  // Keep the settled pose exclusive to the end, even for delayed cuts.
  return Math.min(length - 2, Math.round(Math.max(0, progress) * (length - 1)));
}

// A slow refresh may consume a hold, but never skip a distinct pose.
// Both presenter and audience use the same cursor.
export function nextFrame(frames: readonly number[], prior: number, progress: number, recording = false) {
  // Live motion rounds every pose to the nearest refresh. Waiting for the
  // exact deadline only on the last pose doubles the penultimate hold when
  // the refresh lands just short. Cuts and recording keep strict deadlines.
  const last = frames.length - 1;
  const target = !recording && last > 1 && (1 - progress) * last <= .5
    ? last : frameIndex(frames.length, progress);
  while (prior + 1 < target && frames[prior + 1] === frames[prior]) prior++;
  return Math.min(prior + 1, target);
}

// Include every jump target and each playable edge, even if the default
// route would miss it. Following a link here would revisit cycles.
export function* filmCues(deck: Scene) {
  const first = beginning(deck);
  for (const owner of deck.order) {
    const entry = { ...first, owner };
    yield entry;
    const last = buildsLeft(deck, entry);
    for (let index = 0; index <= last; index++) {
      for (const next of successors(deck, {owner, index})) {
        if (next.link || next.index) yield next;
      }
    }
  }
}

export const fps = 60;

// Ignore sub-nanosecond rounding noise when adding and subtracting cue times.
export function frameAtOrAfter(milliseconds: number, rate = fps) {
  return Math.ceil((milliseconds - 1e-6) * rate / 1000);
}

export function motionFrames(cue: Cue, rate = fps) {
  return frameAtOrAfter(cue.duration * 1000, rate);
}

export function* samples(cue: Cue, rate = fps) {
  const count = motionFrames(cue, rate);
  if (cue.delay && !count) yield 0;
  for (let i = 0; i < count; i++) yield i / count;
  yield 1;
}

// The first build is already settled. Each later interval starts on the
// previous PNG, so only explicit delays repeat the starting pose.
export function* buildCues(deck: Scene, owner: string, index: number, end: number) {
  let cue = { ...beginning(deck), owner, index };
  yield cue;
  while (cue.index < end) {
    cue = successors(deck, cue)[0];
    yield cue;
  }
}

export function* buildSamples(cue: Cue, rate: number) {
  const hold = frameAtOrAfter(cue.delay * 1000, rate);
  for (let i = 0; i < hold; i++) yield 0;
  for (const t of samples(cue, rate)) if (t > 0) yield t;
}
