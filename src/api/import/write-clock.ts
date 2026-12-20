import { child } from "./xml";
import type { Timing } from "../animation";

// Editor duration spans every pass. Office stores one leg in milliseconds.
export function legDuration(timing: Timing) {
  const passes = (timing.cycles ?? 1) * (timing.autoReverse ? 2 : 1);
  return Math.max(1, Math.round(1000 * (timing.duration ?? .6) / passes));
}

// Office can only start or end a ramp at rest. Retain the share of
// the edited duration spent accelerating and decelerating.
export function legRamp(timing: Timing): [number, number] | undefined {
  if (timing.ease !== "smooth") return;
  const [start, end] = timing.ramp ?? [.5, .5];
  if (!timing.rampRange) return [start, end];
  const [lo, hi] = timing.rampRange;
  const span = hi - lo;
  const a = Math.max(0, Math.min(1, (start - lo) / span));
  const b = Math.max(0, Math.min(1 - a, (hi - (1 - end)) / span));
  return [a, b];
}

export function writeCycles(clock: Element, timing: Pick<Timing, "cycles" | "autoReverse">) {
  if (timing.cycles) clock.setAttribute("repeatCount", String(Math.max(1, Math.round(timing.cycles * 1000))));
  else if (clock.hasAttribute("repeatCount")) clock.removeAttribute("repeatCount");
  if (timing.autoReverse) clock.setAttribute("autoRev", "1");
  else if (clock.hasAttribute("autoRev")) clock.removeAttribute("autoRev");
}

// Color and opacity presets drive several simultaneous commands. Only
// retime them together when every command actually shares the same period.
export function writePeriod(node: Element, period: number, parallel = false) {
  if (period < 1 || node.hasAttribute("dur")) return false;
  const clocks = Array.from(node.getElementsByTagNameNS("*", "cBhvr"), behavior => child(behavior, "cTn"));
  if (!clocks.length || (!parallel && clocks.length !== 1)) return false;
  const original = clocks[0]?.getAttribute("dur");
  if (!original || !(Number(original) > 0)) return false;
  for (const clock of clocks) {
    if (!clock || clock.getAttribute("dur") !== original) return false;
    const conditions = child(clock, "stCondLst");
    if (conditions && Array.from(conditions.children).some(c => c.hasAttribute("evt") || Number(c.getAttribute("delay")) !== 0)) return false;
  }
  for (const clock of clocks) clock!.setAttribute("dur", String(period));
  return true;
}
