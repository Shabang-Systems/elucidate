import { flightEdges, flightGroups, type FlightLayer } from "../api/cels/flight";
import { appearanceFilters } from "../api/import/filters";
import { writeMotionPath } from "../api/import/motion";
import type { Point } from "../api/scene";
import type { Animation } from "../api/animation";
import { linkTiming } from "../api/cels/timing";
import { presentationNode as add } from "../api/import/insert-shape";
import { child } from "../api/import/xml";

type Effect = { target: string; flight?: number; group?: string; filter?: string; ramp?: [number, number]; path?: string; spin?: number; show?: boolean; paragraph?: number; blinks?: number; period: number };
export type Build = { delay: number; automatic: boolean; effects: Effect[] };

// If any interval cannot be represented, let the caller render the final pose.
export function nativeBuilds(animation: Animation, owner: string, initial: FlightLayer[] = []) {
  const [slide, ...objects] = initial;
  const bases = new Map(objects.map(item => [item.id, item]));
  const angles = new Map<string, number>();
  const offsets = new Map<string, Point>();
  const builds: Build[] = [];
  const rows = new Map<string, number[]>();
  for (const frame of animation.sequences[owner] ?? []) {
    const step = animation.transitions[frame.id];
    if (!step || step.morphs.length || step.connect.length || step.disconnect.length) return;
    const effects: Effect[] = [];
    const flights = flightGroups(objects, step.changes);
    for (const [target, change] of Object.entries(step.changes)) {
      const timing = linkTiming(step, target);
      const ramp = timing.ease === "smooth" ? timing.ramp ?? [.5, .5] as [number, number] : undefined;
      const period = Math.max(1, Math.round(1000 * (timing.duration ?? .6)));
      if (timing.spin && change.rotation !== undefined) {
        const base = bases.get(target);
        if (!base || (!ramp && timing.ease !== "linear") || Object.keys(change).some(k => k !== "timing" && k !== "rotation")) return;
        const spin = Math.round(60000 * (change.rotation - (angles.get(target) ?? base.rotation ?? 0)));
        effects.push({ target, spin, period, ramp });
        angles.set(target, change.rotation);
        continue;
      }
      if (change.motion || change.x !== undefined || change.y !== undefined) {
        const base = bases.get(target);
        if (!base || (!ramp && timing.ease !== "linear") || timing.blinks ||
            Object.keys(change).some(k => !["x", "y", "motion", "timing"].includes(k))) return;
        const start = offsets.get(target) ?? { x: 0, y: 0 };
        const end = {
          x: typeof change.x === "number" ? change.x - (base.x - slide.x) : start.x,
          y: typeof change.y === "number" ? change.y - (base.y - slide.y) : start.y,
        };
        const path = writeMotionPath(start, end, slide, change.motion);
        effects.push({ target, path, period, ramp });
        offsets.set(target, end);
        continue;
      }
      if (Object.keys(change).some(key => !["show", "appear", "disappear", "timing", "paragraphs"].includes(key))) return;
      const { show } = change;
      if (change.paragraphs) {
        if (show !== undefined || timing.blinks || timing.ease !== "cut") return;
        const prior = rows.get(target) ?? animation.transitions[owner]?.changes[target]?.paragraphs;
        for (const [paragraph, value] of change.paragraphs.entries()) {
          if (value !== 0 && value !== 1) return;
          if ((prior?.[paragraph] ?? 1) !== value) effects.push({ target, paragraph, show: !!value, period: 1 });
        }
        rows.set(target, change.paragraphs);
      } else if (timing.blinks && show === undefined) {
        const period = Math.round(1000 * (timing.duration ?? .6) / timing.blinks);
        effects.push({ target, period, blinks: timing.blinks });
      } else if (show !== undefined && (timing.ease === "cut" || change[show ? "appear" : "disappear"] === "instant")) {
        effects.push({ target, show, period: 1 });
      } else if (show !== undefined && (timing.ease === "linear" || ramp)) {
        const name = change[show ? "appear" : "disappear"] ?? "fade";
        const flight = flightEdges[name];
        if (flight) {
          effects.push({ target, show, flight, period, ramp, group: flights.get(target)?.id });
          continue;
        }
        const filter = appearanceFilters(show)[name]?.[0];
        if (typeof filter !== "string") return;
        effects.push({ target, show, filter, period, ramp });
      } else return;
    }
    if (!effects.length) return;
    builds.push({ delay: Math.round(frame.delay * 1000), automatic: frame.automatic, effects });
  }
  return builds;
}

function parallel(parent: Element, id: number, delay: number | string) {
  const time = add(add(parent, "par"), "cTn", { id, fill: "hold" });
  add(add(time, "stCondLst"), "cond", { delay });
  return time;
}

function behaviorFor(command: Element, id: number, spid: number, dur: number, fill: "hold" | "remove") {
  const behavior = add(command, "cBhvr");
  const duration = add(behavior, "cTn", { id, dur, fill });
  const target = add(add(behavior, "tgtEl"), "spTgt", { spid });
  return { behavior, duration, target };
}

function visibility(parent: Element, show: boolean) {
  add(parent, "strVal", { val: show ? "visible" : "hidden" });
}

function setVisibility(commands: Element, id: number, spid: number, show: boolean, delay: number) {
  const set = add(commands, "set");
  const { behavior, duration, target } = behaviorFor(set, id, spid, 1, "hold");
  add(add(duration, "stCondLst"), "cond", { delay });
  add(add(behavior, "attrNameLst"), "attrName").textContent = "style.visibility";
  visibility(add(set, "to"), show);
  return target;
}

function writeFlightAxis(commands: Element, clock: number, id: number, effect: Effect, axis: "x" | "y") {
  const command = add(commands, "anim", { calcmode: "lin", valueType: "num" });
  const { behavior } = behaviorFor(command, clock, id, effect.period, effect.show ? "hold" : "remove");
  behavior.setAttribute("additive", "base");
  add(add(behavior, "attrNameLst"), "attrName").textContent = "ppt_" + axis;
  // Office resolves these expressions against the edited shape at playback.
  const prefix = effect.show ? "#ppt_" : "ppt_";
  const home = prefix + axis;
  const size = prefix + (axis === "x" ? "w" : "h") + "/2";
  const away = effect.flight! & (axis === "x" ? 8 : 1) ? "0-" + size
    : effect.flight! & (axis === "x" ? 2 : 4) ? "1+" + size : home;
  const values = add(command, "tavLst");
  for (const [i, val] of (effect.show ? [away, home] : [home, away]).entries()) {
    add(add(add(values, "tav", { tm: i * 100000 }), "val"), "strVal", { val });
  }
}

export function writeBuilds(root: Element, builds: Build[], ids: Map<string, number>) {
  const timing = add(root, "timing");
  root.insertBefore(timing, child(root, "extLst") ?? null);
  const tree = add(add(add(timing, "tnLst"), "par"), "cTn", { id: 1, dur: "indefinite", restart: "never", nodeType: "tmRoot" });
  const sequence = add(add(tree, "childTnLst"), "seq", { concurrent: 1, nextAc: "seek" });
  const main = add(sequence, "cTn", { id: 2, dur: "indefinite", nodeType: "mainSeq" });
  const timeline = add(main, "childTnLst");
  const text = new Set<number>();
  let next = 3;
  for (const build of builds) {
    const trigger = parallel(timeline, next++, build.automatic ? 0 : "indefinite");
    const group = parallel(add(trigger, "childTnLst"), next++, 0);
    const effects = add(group, "childTnLst");
    const animated = new Set<string>();
    for (const [index, effect] of build.effects.entries()) {
      // Interleaved groups may have been flattened to preserve stacking.
      const group = effect.group && ids.has(effect.group) ? effect.group : undefined;
      if (group && animated.has(group)) continue;
      if (group) animated.add(group);
      const id = ids.get(group ?? effect.target);
      if (!id) throw new Error("missing_animation_target");
      const clock = parallel(effects, next++, build.delay);
      clock.setAttribute("nodeType", index ? "withEffect" : build.automatic ? "afterEffect" : "clickEffect");
      if (effect.ramp) {
        clock.setAttribute("accel", String(Math.round(effect.ramp[0] * 100000)));
        clock.setAttribute("decel", String(Math.round(effect.ramp[1] * 100000)));
      }
      const spin = effect.spin !== undefined;
      clock.setAttribute("presetClass", effect.path ? "path" : spin || effect.blinks ? "emph" : effect.show ? "entr" : "exit");
      clock.setAttribute("presetID", effect.path ? "0" : spin ? "8" : effect.blinks ? "35" : "1");
      clock.setAttribute("presetSubtype", "0");
      const commands = add(clock, "childTnLst");
      if (effect.flight) {
        clock.setAttribute("presetID", "2");
        clock.setAttribute("presetSubtype", String(effect.flight));
        if (effect.show) setVisibility(commands, next++, id, true, 0);
        writeFlightAxis(commands, next++, id, effect, "x");
        writeFlightAxis(commands, next++, id, effect, "y");
        if (!effect.show) setVisibility(commands, next++, id, false, effect.period - 1);
        continue;
      }
      if (effect.filter) {
        const preset = Object.values(appearanceFilters(!!effect.show)).find(([name]) => name === effect.filter);
        if (!preset) throw new Error("unknown_animation_filter");
        clock.setAttribute("presetID", String(preset[1]));
        clock.setAttribute("presetSubtype", String(preset[2]));
        setVisibility(commands, next++, id, !!effect.show, effect.show ? 0 : effect.period);
        const animation = add(commands, "animEffect", { transition: effect.show ? "in" : "out", filter: effect.filter });
        // Holding the filter masks subsequent builds on the same object.
        behaviorFor(animation, next++, id, effect.period, "remove");
        continue;
      }
      if (spin || effect.path) {
        const command = effect.path
          ? add(commands, "animMotion", { origin: "layout", path: effect.path, pathEditMode: "relative" })
          : add(commands, "animRot", { by: effect.spin! });
        const { behavior } = behaviorFor(command, next++, id, effect.period, "hold");
        if (effect.path) behavior.setAttribute("additive", "base");
        const attributes = add(behavior, "attrNameLst");
        for (const axis of spin ? ["r"] : ["ppt_x", "ppt_y"]) add(attributes, "attrName").textContent = axis;
        continue;
      }
      if (effect.blinks) {
        const command = add(commands, "anim", { calcmode: "discrete", valueType: "str" });
        const { behavior } = behaviorFor(command, next++, id, effect.period, "hold");
        add(add(behavior, "attrNameLst"), "attrName").textContent = "style.visibility";
        clock.setAttribute("repeatCount", String(effect.blinks * 1000));
        const values = add(command, "tavLst");
        visibility(add(add(values, "tav", { tm: 0 }), "val"), false);
        visibility(add(add(values, "tav", { tm: 50000 }), "val"), true);
        continue;
      }
      const target = setVisibility(commands, next++, id, !!effect.show, 0);
      if (effect.paragraph !== undefined) {
        text.add(id);
        clock.setAttribute("grpId", "0");
        add(add(target, "txEl"), "pRg", { st: effect.paragraph, end: effect.paragraph });
      }
    }
  }
  if (text.size) {
    const list = add(timing, "bldLst");
    for (const spid of text) add(list, "bldP", { spid, grpId: 0, build: "p" });
  }
  for (const [list, evt] of [["prevCondLst", "onPrev"], ["nextCondLst", "onNext"]]) {
    const condition = add(add(sequence, list), "cond", { evt, delay: 0 });
    add(add(condition, "tgtEl"), "sldTgt");
  }
}
