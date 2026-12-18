import type { Cue } from "../sequence";
import { clipKey, type Film } from "./film";

export const fps = 60;
export type Take = { at: number; cue: Cue; deadline: number; black: boolean }[];

// Only navigation and visibility changes are clocked during the talk.
// Sample the original clips on a fixed grid, independent of monitor refresh.
export function* timeline(clips: Film["clips"], take: Take, stop: number) {
  if (!take.length) return;
  const start = take[0].at;
  const count = Math.max(1, Math.ceil((stop - start) * fps / 1000));
  let index = 0;
  for (let i = 0; i < count; i++) {
    const time = start + i * 1000 / fps;
    while (index + 1 < take.length && take[index + 1].at <= time) index++;
    const {cue, deadline, black} = take[index];
    const frames = clips[clipKey(cue)];
    // Quantize the motion origin once. A click between two video ticks
    // must not round the first sample forward or duplicate the last one.
    const first = Math.ceil((deadline - cue.duration * 1000 - start) * fps / 1000);
    const position = time >= deadline ? frames.length - 1 : Math.max(0, Math.min(i - first, frames.length - 2));
    const frame = black ? null : frames[position];
    const timestamp = Math.round(i * 1e6 / fps);
    yield {frame, timestamp, duration: Math.round((i + 1) * 1e6 / fps) - timestamp, i, count};
  }
}
