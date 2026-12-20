import { paintDestination, textEmphasis } from "./emphasis";
import type { TextSteps } from "../animation";
import { textOffsets } from "../cels/text-steps";
import type { Layer } from "./deck";
import { clockRepeats, clockReverses, clockSpeed } from "./powerpoint-motion";
import { child, first, num, percentage } from "./xml";

type Command = { node: Element; action: Element; clock?: Element };
type Track = Command & { kind: string | null; type: string | null; wait: number; range?: Element; textBounds?: [number,number]; targets?: readonly Layer[] };
type Stagger = Pick<TextSteps, "unit" | "backwards"> & { gap: number };
type Pass = ReturnType<typeof effectSpan> & { restart: boolean; returning: boolean; fraction: number };
type Scheduled<T> = T & { continuation?: boolean; pass?: Pass };

// A track can point at a single command or its enclosing effect.
export function effectCommand(action: Element, name: string) {
  return action.localName === name ? action : first(action, name);
}

// The gap between starts belongs to each pass, including a return pass.
export function textSpan({ unit, backwards, gap }: Stagger, duration: number, text: string, from = 0, to = text.length) {
  const offsets = textOffsets(text, unit, from, to);
  if (offsets.length < 3) return;
  const span = duration + (offsets.length - 2) * gap;
  return { duration: span, textSteps: { unit, offsets, interval: gap / span, backwards } };
}

// A 1 ms visibility gate often precedes the filter that owns the duration.
export function effectSpan({ node, action, clock, targets, range, textBounds, kind }: Track, reversible: boolean) {
  const behaviors = Array.from(action.getElementsByTagNameNS("*", "cBhvr"));
  const instant = behaviors.length === 1 && !!first(node, "set");
  const span = behaviors.reduce((max, behavior) => {
    const local = child(behavior, "cTn");
    return Math.max(max, num(local, "dur") / clockSpeed(local));
  }, 1);
  const reverse = reversible && [node, clock].some(clockReverses);
  const local = clockRepeats(clock);
  const speed = clockSpeed(node);
  const legMs = num(node, "dur", span);
  const leg = legMs / (1000 * speed);
  const iterate = targets?.some(layer => layer.content.kind === "text")
    ? child(node, "iterate") ?? child(clock, "iterate") : undefined;
  const unit = iterate?.getAttribute("type");
  const gap = child(iterate, "tmAbs")
    ? num(child(iterate, "tmAbs"), "val") / (1000 * speed)
    : leg * percentage(child(iterate, "tmPct"), "val");
  const stagger: Stagger | undefined = gap > 0 && (unit === "lt" || unit === "wd")
    ? { unit: unit === "lt" ? "character" : "word", gap,
      backwards: ["true", "1"].includes(iterate?.getAttribute("backwards") ?? "") } : undefined;
  // Count just the words or letters covered by this build.
  const label = targets?.length === 1 && (!range || textBounds) && (kind === "entr" || kind === "exit")
    ? targets[0].content : undefined;
  const full = stagger && label?.kind === "text" ? textSpan(stagger, leg, label.text, textBounds?.[0], textBounds?.[1]) : undefined;
  const cycle = (full ? full.duration * 1000 * speed : legMs) * (reverse ? 2 : 1);
  const repeat = local * clockRepeats(node, cycle * local);
  const duration = cycle * repeat / (1000 * speed);
  const a = percentage(clock, "accel", percentage(node, "accel"));
  const b = percentage(clock, "decel", percentage(node, "decel"));
  return { instant, reverse, repeat, duration, a, b, stagger, textSteps: full?.textSteps };
}

// Only expand a looping fade or spin when a switch needs an intermediate pose.
// Its endpoints become ordinary keyframes and restarts get a zero-time cut.
export function scheduleTrigger<T extends Track>(group: T[]): Scheduled<T>[] {
  const switches = group.filter(({ action }) => action.localName === "set" &&
    (textEmphasis(action) || paintDestination(action)?.channel.text));
  if (!switches.length) return group;
  const boundaries = new Set(switches.map(t => t.wait));
  // A single formatting offset can coexist with an independent rotation clock.
  const splitSpins = boundaries.size > 1 || group.some(t => t.kind === "path" || t.kind === "entr" || t.kind === "exit");
  const tracks: Scheduled<T>[] = [];
  for (const track of group) {
    const { node, kind, wait } = track;
    const fade = (kind === "entr" || kind === "exit") && num(node, "presetID") === 10 &&
      first(node, "animEffect")?.getAttribute("filter") === "fade";
    const spin = kind === "emph" && effectCommand(track.action, "animRot");
    const grouped = spin && (track.targets?.length ?? 0) > 1;
    if ((!fade && !(spin && (grouped || splitSpins))) || (track.range && !track.textBounds)) {
      tracks.push(track);
      continue;
    }
    // A fade or group turn needs a separate keyframe for a simultaneous style.
    if (fade || grouped) boundaries.add(wait);
    const span = effectSpan(track, true);
    if (span.stagger && !span.textSteps && (track.targets?.length !== 1 || track.targets[0].content.kind !== "text")) {
      tracks.push(track);
      continue;
    }
    const { duration, reverse, repeat, a, b, textSteps } = span;
    const passes = repeat * (reverse ? 2 : 1);
    const period = duration / passes;
    if ((spin && !reverse && repeat === 1) || !(passes > 0 && passes <= 4096 && period > .001) ||
        !switches.some(s => s.wait >= wait && s.wait < wait + duration * 1000)) {
      tracks.push(track);
      continue;
    }
    for (let i = 0; i < passes; i++) {
      const at = wait + i * period * 1000;
      const fraction = Math.min(1, passes-i);
      const returning = reverse && i % 2 === 1;
      // A return traverses the original easing backwards.
      const pass = { ...span, duration: period * fraction, fraction, returning, restart: i > 0 && !reverse,
        textSteps: returning && textSteps ? { ...textSteps, backwards: !textSteps.backwards } : textSteps,
        repeat: 1, reverse: false, a: returning ? b : a, b: returning ? a : b };
      const opposite = kind === "entr" ? "exit" : "entr";
      tracks.push({ ...track, kind: fade && returning ? opposite : kind, wait: at, pass });
      boundaries.add(at);
    }
  }
  if (boundaries.size < 2 && !tracks.some(t => t.kind === "path" || t.pass)) return group;
  // A switch and a turnaround can coincide even if nested XML clocks
  // introduce a few ulps of error. Keep the original trigger on the first pose.
  const trigger = group[0].type;
  tracks.sort((a,b) => a.wait - b.wait);
  for (let n = 0; n < tracks.length;) {
    const start = n++, wait = tracks[start].wait;
    let split = boundaries.has(wait);
    while (n < tracks.length && tracks[n].wait - wait < 1e-7) {
      split ||= boundaries.has(tracks[n].wait);
      n++;
    }
    for (let i = start; i < n; i++) {
      const continuation = i > 0 && i === start && split;
      tracks[i] = { ...tracks[i], wait, continuation, type: !i ? trigger : continuation ? "afterEffect" : "withEffect" };
    }
  }
  return tracks;
}
