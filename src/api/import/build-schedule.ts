import { paintDestination, textEmphasis } from "./emphasis";
import { clockRepeats, clockReverses, clockSpeed } from "./powerpoint-motion";
import { child, first, num, percentage } from "./xml";

type Command = { node: Element; action: Element; clock?: Element };
type Track = Command & { kind: string | null; type: string | null; wait: number; range?: Element; targets?: readonly unknown[] };
type Pass = ReturnType<typeof effectSpan> & { restart: boolean; returning: boolean; fraction: number };
type Scheduled<T> = T & { continuation?: boolean; pass?: Pass; staggeredFade?: boolean };

// A track can point at a single command or its enclosing effect.
export function effectCommand(action: Element, name: string) {
  return action.localName === name ? action : first(action, name);
}

// A 1 ms visibility gate often precedes the filter that owns the duration.
export function effectSpan({ node, action, clock }: Command, reversible: boolean) {
  const behaviors = Array.from(action.getElementsByTagNameNS("*", "cBhvr"));
  const instant = behaviors.length === 1 && !!first(node, "set");
  const span = behaviors.reduce((max, behavior) => {
    const local = child(behavior, "cTn");
    return Math.max(max, num(local, "dur") / clockSpeed(local));
  }, 1);
  const reverse = reversible && [node, clock].some(clockReverses);
  const local = clockRepeats(clock);
  const cycle = num(node, "dur", span) * (reverse ? 2 : 1);
  const repeat = local * clockRepeats(node, cycle * local);
  const duration = cycle * repeat / (1000 * clockSpeed(node));
  const a = percentage(clock, "accel", percentage(node, "accel"));
  const b = percentage(clock, "decel", percentage(node, "decel"));
  return { instant, reverse, repeat, duration, a, b };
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
    const { node, clock, kind, wait } = track;
    const fade = (kind === "entr" || kind === "exit") && num(node, "presetID") === 10 &&
      first(node, "animEffect")?.getAttribute("filter") === "fade";
    const spin = kind === "emph" && effectCommand(track.action, "animRot");
    const grouped = spin && (track.targets?.length ?? 0) > 1;
    if ((!fade && !(spin && (grouped || splitSpins))) || track.range) {
      tracks.push(track);
      continue;
    }
    // A fade or group turn needs a separate keyframe for a simultaneous style.
    if (fade || grouped) boundaries.add(wait);
    // A stagger includes the delay before the last word or letter. Split the
    // full text clock after layout has supplied the unit boundaries.
    if (child(node, "iterate") || child(clock, "iterate")) {
      tracks.push({ ...track, staggeredFade: fade });
      continue;
    }
    const { duration, reverse, repeat, a, b, instant } = effectSpan(track, true);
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
      const pass = { duration: period * fraction, fraction, returning, restart: i > 0 && !reverse,
        instant, repeat: 1, reverse: false, a: returning ? b : a, b: returning ? a : b };
      const opposite = kind === "entr" ? "exit" : "entr";
      tracks.push({ ...track, kind: fade && returning ? opposite : kind, wait: at, pass });
      boundaries.add(at);
    }
  }
  if (boundaries.size < 2 && !tracks.some(t => t.kind === "path" || t.pass)) return tracks;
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
