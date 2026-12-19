import type { Cue } from "../sequence";
import { clipKey, fps, frameAtOrAfter, motionFrames, type Film } from "./film";

export type Take = { at: number; cue: Cue; deadline: number; black: boolean }[];

// Only navigation and visibility changes are clocked during the talk.
// Sample the original clips on a fixed grid, independent of monitor refresh.
export function* timeline(clips: Film["clips"], take: Take, stop: number) {
  if (!take.length) return;
  const start = take[0].at;
  const events = take.map(({at, cue, deadline, black}) => {
    // Rounding both boundaries independently can drop the last moving
    // pose when the click and duration fall between different ticks.
    const first = frameAtOrAfter(deadline - start - cue.duration * 1000);
    return {
      at: frameAtOrAfter(at - start),
      first,
      end: deadline ? first + motionFrames(cue) : 0,
      frames: clips[clipKey(cue)],
      black,
    };
  });
  // Stop is exclusive, but the last accepted event and a completed
  // animation's endpoint each need a sample, even with zero end delay.
  const last = events[events.length - 1];
  const completed = take[take.length - 1].deadline <= stop;
  const count = Math.max(frameAtOrAfter(stop - start), last.at + 1, completed ? last.end + 1 : 0);
  let index = 0;
  for (let i = 0; i < count; i++) {
    while (index + 1 < events.length && events[index + 1].at <= i) index++;
    const {first, end, frames, black} = events[index];
    const position = i >= end ? frames.length - 1 : Math.max(0, Math.min(i - first, frames.length - 2));
    const frame = black ? null : frames[position];
    const timestamp = Math.round(i * 1e6 / fps);
    yield {frame, timestamp, duration: Math.round((i + 1) * 1e6 / fps) - timestamp, i, count};
  }
}
