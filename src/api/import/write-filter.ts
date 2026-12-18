import { legDuration } from "./write-clock";
import type { Change, Timing } from "../animation";
import { equivalent } from "../equivalent";
import { appearanceFilters } from "./filters";
import { presentationNode as add } from "./insert-shape";
import { child, first } from "./xml";

export type VisibilityFilter = Pick<Timing, "cycles" | "autoReverse"> & {
  show: boolean;
  filter: string;
  period: number;
  ramp?: [number, number];
};

export function filterRevision(before: Change | undefined, after: Change | undefined) {
  if (!before || !after?.timing || (before.show === undefined && !before.paragraphs)) return;
  const show = before.show ?? (after.disappear === undefined);
  const side = show ? "appear" : "disappear";
  const { timing } = after;
  if (before[side] === after[side] && equivalent(before.timing, timing)) return;
  if (!["cut","linear","smooth"].includes(timing.ease) ||
      Object.keys(timing).some(k => !["ease","duration","offset","ramp","cycles","autoReverse"].includes(k))) return;
  const name = after[side] ?? "fade";
  const filter = timing.ease === "cut" || name === "instant" ? "instant" : appearanceFilters(show)[name]?.[0];
  if (!filter) return;
  const visibility: VisibilityFilter = {
    show, filter, period: filter === "instant" ? 1 : legDuration(timing),
    cycles: timing.cycles, autoReverse: timing.autoReverse,
    ramp: timing.ease === "smooth" ? timing.ramp ?? [.5,.5] : undefined,
  };
  const fields = after[side] === undefined ? {timing} : {timing, [side]:after[side]};
  return { visibility, fields };
}

// A visibility command owns the target, which may be a shape, its
// background, or a paragraph range. The filter must use the same target.
export function writeFilter(clock: Element, effect: VisibilityFilter, next: number) {
  const commands = child(clock, "childTnLst");
  const set = child(commands, "set");
  const behavior = child(set, "cBhvr");
  const target = child(behavior, "tgtEl");
  const visibility = child(behavior, "cTn");
  const start = child(child(visibility, "stCondLst"), "cond");
  const existing = child(commands, "animEffect");
  // Only whole, finite cycles can be represented by the editor clock.
  if (clock.hasAttribute("repeatCount")) {
    const cycles = Number(clock.getAttribute("repeatCount")) / 1000;
    if (!Number.isInteger(cycles) || cycles < 1) return false;
  }
  if (!commands || !target || !visibility || !start || commands.children.length !== (existing ? 2 : 1) ||
      clock.hasAttribute("dur") ||
      clock.getAttribute("presetClass") !== (effect.show ? "entr" : "exit") ||
      first(behavior, "attrName")?.textContent !== "style.visibility") return false;
  const preset = Object.values(appearanceFilters(effect.show)).find(([name]) => name === effect.filter);
  if (!preset && effect.filter !== "instant") return false;
  const [a,b] = effect.ramp ?? [0,0];
  clock.setAttribute("accel", String(Math.round(a * 100000)));
  clock.setAttribute("decel", String(Math.round(b * 100000)));
  clock.setAttribute("presetID", String(preset?.[1] ?? 1));
  clock.setAttribute("presetSubtype", String(preset?.[2] ?? 0));
  visibility.setAttribute("dur", "1");
  start.setAttribute("delay", String(effect.show ? 0 : effect.period - 1));
  if (!preset) {
    if (existing) commands.removeChild(existing);
    return true;
  }
  const mask = existing ?? add(commands, "animEffect");
  mask.setAttribute("filter", effect.filter);
  mask.setAttribute("transition", effect.show ? "in" : "out");
  const action = child(mask, "cBhvr") ?? add(mask, "cBhvr");
  const duration = child(action, "cTn") ?? add(action, "cTn", {id:next});
  duration.setAttribute("dur", String(effect.period));
  // Holding the filter masks subsequent builds on the same object.
  duration.setAttribute("fill", "remove");
  if (!existing) action.append(target.cloneNode(true));
  return true;
}
