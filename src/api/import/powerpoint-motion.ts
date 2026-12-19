import { emphasisActions } from "./emphasis";
import { child, first, num, percentage } from "./xml";
import { flightEdges } from "../cels/flight";
import { objectEffects } from "../cels/object-effects";
import { zoomEffects } from "../cels/zoom";

// Only the file converters use preset numbers, edge bit masks and axis expressions.
const ids = { crawl: 7, peek: 12, spiral: 15, stretch: 17, swivel: 19 };
const directions = { top: 1, right: 2, bottom: 4, left: 8, center: 0, horizontal: 10, vertical: 5 };
export const movementPresets = Object.fromEntries(Object.entries(objectEffects).map(([name, effect]) =>
  [name, { id: ids[effect.kind], subtype: directions[effect.direction] }]));

export const flightPresets = Object.fromEntries(Object.entries(flightEdges).map(([name, {x,y}]) =>
  [name, (x < 0 ? 8 : x > 0 ? 2 : 0) | (y < 0 ? 1 : y > 0 ? 4 : 0)]));

type ZoomPreset = typeof zoomEffects[string] & { enter: number; exit: number; expression: string };
export const zoomPresets: Readonly<Record<string, ZoomPreset>> = {
  scale: { ...zoomEffects.scale, enter: 16, exit: 32, expression: "0" },
  zoomFade: { ...zoomEffects.zoomFade, enter: 16, exit: 32, expression: "0" },
  zoomLarge: { ...zoomEffects.zoomLarge, enter: 32, exit: 16, expression: "4" },
  zoomSmaller: { ...zoomEffects.zoomSmaller, enter: 272, exit: 288, expression: "2/3" },
  zoomLarger: { ...zoomEffects.zoomLarger, enter: 288, exit: 272, expression: "4/3" },
  zoomCenter: { ...zoomEffects.zoomCenter, enter: 528, exit: 544, expression: "0" },
  zoomBottom: { ...zoomEffects.zoomBottom, enter: 36, exit: 20, expression: "(6*min(max(ppt_w*ppt_h,.3),1)-7.4)/-.7" },
};

// A time node scales its own duration and the timeline its children run on.
// Its start condition is measured on the parent timeline.
export function clockSpeed(clock: Element | undefined) {
  const speed = percentage(clock, "spd", 1);
  return speed > 0 ? speed : 1;
}

export function clockReverses(clock: Element | undefined) {
  return ["true","1"].includes(clock?.getAttribute("autoRev") ?? "");
}

// A repeat duration limits the number of complete cycles on this clock,
// before its own speed is applied. A finite count can stop playback sooner.
export function clockRepeats(clock: Element | undefined, cycle = num(clock, "dur") * (clockReverses(clock) ? 2 : 1)) {
  const count = num(clock, "repeatCount", Infinity) / 1000;
  const duration = num(clock, "repeatDur");
  if (cycle > 0 && duration > 0) {
    const passes = duration / cycle;
    const whole = Math.round(passes);
    if (whole > 0 && Math.abs(passes - whole) < 1e-9) return Math.min(whole, count);
  }
  return Number.isFinite(count) ? count : 1;
}

// Parallel paint commands can describe one effect. A visibility set
// merely gates a filter and must never supply its 1 ms clock.
export function effectClocks(node: Element) {
  const kind = node.getAttribute("presetClass");
  const behaviors = Array.from(node.getElementsByTagNameNS("*", "cBhvr"));
  const set = first(node, "set");
  let actions = behaviors;
  if (kind === "entr" || kind === "exit") {
    // Fly and zoom split position and size across simultaneous axis commands.
    // Peek and fading zoom add a filter. Ignore the separate visibility gate.
    actions = ["anim", "animEffect"].flatMap(tag =>
      Array.from(node.getElementsByTagNameNS("*", tag), action => child(action, "cBhvr"))
        .filter(behavior => behavior !== undefined));
    // A standalone visibility set owns its own delay.
    if (!actions.length && behaviors.length === 1 && set) actions = behaviors;
    if (!actions.length) return [];
  } else if (kind === "emph" && first(node, "animClr")) {
    actions = Array.from(node.getElementsByTagNameNS("*", "animClr"), c => child(c, "cBhvr")).filter(b => b !== undefined);
  } else {
    const marker = kind === "emph" && ["9", "35"].includes(node.getAttribute("presetID") ?? "");
    const format = set && emphasisActions(node).length === behaviors.length;
    const transform = ["animMotion", "animRot", "animScale"].some(tag => first(node, tag));
    if (!marker && !format && (behaviors.length !== 1 || !transform)) return [];
  }
  const leader = child(actions[0], "cTn");
  if (!leader) return [];
  // Equivalent XML spellings must agree even when one axis omits a default.
  const ramp = (clock: Element, field: string) => percentage(clock, field, percentage(node, field));
  const delay = first(child(leader, "stCondLst"), "cond")?.getAttribute("delay") ?? "0";
  const clocks = (kind === "emph" ? behaviors : actions).map(b => child(b, "cTn")).filter(c => c !== undefined);
  const shared = clocks.filter(clock =>
    (first(child(clock, "stCondLst"), "cond")?.getAttribute("delay") ?? "0") === delay &&
    clock.getAttribute("dur") === leader.getAttribute("dur") && clockSpeed(clock) === clockSpeed(leader) &&
    clockRepeats(clock) === clockRepeats(leader) &&
    clockReverses(clock) === clockReverses(leader) &&
    ramp(clock, "accel") === ramp(leader, "accel") && ramp(clock, "decel") === ramp(leader, "decel"));
  const synchronized = new Set(shared);
  return actions.every(b => synchronized.has(child(b, "cTn")!)) ? shared : [];
}
