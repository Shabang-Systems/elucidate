import { createContext } from "react";
import type { Scene } from "../../api/scene";
import { beginning, successors, type Cue } from "../sequence";

export type Artwork = string | {
  tag: string;
  svg: boolean;
  attrs: Record<string, string>;
  children: number[];
  page?: number;
  styles?: [number, string][];
};

export type Film = {
  nodes: Artwork[];
  clips: Record<string, number[]>;
  images: string[];
  pages: string[];
  fonts?: { family: string; weight: string; style: string; url: string }[];
};

export type Projector = { film: Film; originals: string[]; screens: Set<(progress: number) => void> };
export const Recorded = createContext<Projector | null>(null);

export function clipKey({ owner, index, link }: Cue) {
  return link ? "link/" + link : owner + "/" + index;
}

// Resolve exactly the pictures in a settled pose, including images supplied
// by keyframes. Shared subtrees and repeated pictures only need one decode.
export function frameImages(film: Film, cue: Cue) {
  const frames = film.clips[clipKey(cue)];
  const nodes = new Set([frames[frames.length - 1]]);
  const urls = new Set<string>();
  for (const id of nodes) {
    const node = film.nodes[id];
    if (typeof node === "string") continue;
    const href = node.attrs.href;
    if (href?.startsWith("image/")) urls.add(film.images[Number(href.slice(6))]);
    for (const child of node.children) nodes.add(child);
  }
  return urls;
}

export function prepareFrame(film: Film, cue: Cue) {
  const urls = frameImages(film, cue);
  if (!urls.size) return;
  return Promise.allSettled(Array.from(urls, url => {
    const image = new Image();
    image.src = url;
    return image.decode();
  }));
}

export function frameIndex(length: number, progress: number) {
  if (length <= 1 || progress >= 1) return length - 1;
  // Keep the settled pose exclusive to the end, even for delayed cuts.
  return Math.min(length - 2, Math.round(Math.max(0, progress) * (length - 1)));
}

// A slow refresh may consume a hold, but never skip a distinct pose.
// Both presenter and audience use the same cursor.
export function nextFrame(frames: readonly number[], prior: number, progress: number) {
  const target = frameIndex(frames.length, progress);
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
    const last = deck.animation?.sequences[owner]?.length ?? 0;
    for (let index = 0; index <= last; index++) {
      for (const next of successors(deck, {owner, index})) {
        if (next.link || next.index) yield next;
      }
    }
  }
}

export const fps = 60;

// Ignore sub-nanosecond rounding noise when adding and subtracting cue times.
export function frameAtOrAfter(milliseconds: number) {
  return Math.ceil((milliseconds - 1e-6) * fps / 1000);
}

export function motionFrames(cue: Cue) {
  return frameAtOrAfter(cue.duration * 1000);
}

export function* samples(cue: Cue) {
  const count = motionFrames(cue);
  if (cue.delay && !count) yield 0;
  for (let i = 0; i < count; i++) yield i / count;
  yield 1;
}
