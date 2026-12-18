import { cueProgress, type Cue } from "../sequence";
import { clipKey, frameIndex, type Film } from "./film";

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
    const frame = black ? null : frames[frameIndex(frames.length, cueProgress(cue, deadline, time))];
    const timestamp = Math.round(i * 1e6 / fps);
    yield {frame, timestamp, duration: Math.round((i + 1) * 1e6 / fps) - timestamp, i, count};
  }
}
