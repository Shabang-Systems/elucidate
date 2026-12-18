import type { Timing } from "../animation";

// Editor duration spans every pass. Office stores one leg in milliseconds.
export function legDuration(timing: Timing) {
  const passes = (timing.cycles ?? 1) * (timing.autoReverse ? 2 : 1);
  return Math.max(1, Math.round(1000 * (timing.duration ?? .6) / passes));
}

export function writeCycles(clock: Element, timing: Pick<Timing, "cycles" | "autoReverse">) {
  if (timing.cycles) clock.setAttribute("repeatCount", String(timing.cycles * 1000));
  else if (clock.hasAttribute("repeatCount")) clock.removeAttribute("repeatCount");
  if (timing.autoReverse) clock.setAttribute("autoRev", "1");
  else if (clock.hasAttribute("autoRev")) clock.removeAttribute("autoRev");
}
