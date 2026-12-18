import type { SlideEffect, SlideLink, Timing, Transition } from "../animation";
import { equivalent } from "../equivalent";
import { linkTiming, setLinkTiming, slideEffect } from "./timing";

// Random stores one choice so scrubbing, practice and the player agree.
export function resolvedEffect(effect: SlideEffect): SlideEffect {
  if (effect.kind !== "random") return effect;
  const kind = effect.variant && effect.variant !== "random" ? effect.variant : "wheel";
  return { ...effect, kind, ...(kind === "wheel" && { spokes: effect.spokes ?? 1 }) };
}

// A plain fade follows a half cosine. Through-black shapes its own fade.
export function defaultSlideTiming(kind: SlideEffect["kind"], duration: number, black = false): Timing {
  if (!duration || (kind === "cut" && !black)) return { ease: "cut", duration: 0 };
  if (kind === "fade" && !black) return { duration, ease: "bezier", curve: [.3642, 0, .6358, 1] };
  return { duration, ease: kind === "morph" ? "glide" : kind === "push" ? "quadratic" : "linear" };
}

// Follow the new effect's clock only when the previous clock was still its default.
// The object's own matches and timing remain available when returning to Morph.
export function setSlideEffect(link: SlideLink, step: Transition, effect: SlideEffect, black = false) {
  const previous = slideEffect(link, step);
  const clock = linkTiming(step, link.to);
  const duration = clock.duration ?? .6;
  const useDefault = equivalent(clock, defaultSlideTiming(previous, duration, link.throughBlack));
  link.effect = effect;
  if (black) link.throughBlack = true;
  else delete link.throughBlack;
  if (effect.kind !== "morph") delete link.stagedFade;
  else if (previous !== "morph") link.stagedFade = true;
  if (effect.kind === "cut" || clock.ease === "cut" || useDefault)
    setLinkTiming(step, link.to, defaultSlideTiming(effect.kind, duration || .6, black), link.to);
}
