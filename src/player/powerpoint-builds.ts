import { writeFilter } from "../api/import/write-filter";
import { movementPresets, zoomPresets, flightPresets } from "../api/import/powerpoint-motion";
import { paintChannels, writeHue, writeOpacity } from "../api/import/emphasis";
import { property } from "../api/import/write-paint";
import { axisSamples, type Axis } from "./powerpoint-axes";
import { legDuration, writeCycles } from "../api/import/write-clock";
import { motionOffset } from "../api/cels/motion";
import { transformTargets } from "./powerpoint-transforms";
import type { Growth } from "../api/cels/growth";
import { effectGroups, type FlightLayer } from "../api/cels/flight";
import { appearanceFilters } from "../api/import/filters";
import { writeMotionPath } from "../api/import/motion";
import type { Point } from "../api/scene";
import { entrance, type Animation, type Change, type Timing } from "../api/animation";
import { linkTiming } from "../api/cels/timing";
import { presentationNode as add } from "../api/import/insert-shape";
import { child } from "../api/import/xml";

type Effect = Pick<Timing, "hue" | "temporaryOpacity" | "flash" | "offset" | "cycles" | "autoReverse"> & { target: string; paint?: { attribute: string; color: string }; grow?: Growth; preset?: string; flight?: number; zoom?: string; group?: string; filter?: string; ramp?: [number, number]; path?: string; spin?: number; show?: boolean; paragraph?: number; blinks?: number; period: number };
export type Build = { delay: number; automatic: boolean; effects: Effect[] };

function visibilityEffect(track: Effect, show: boolean, change: Change, timing: Timing): Effect | undefined {
  const name = change[show ? "appear" : "disappear"] ?? "fade";
  if (timing.ease === "cut" || name === "instant") return { ...track, show, period: 1 };
  if (timing.ease !== "linear" && !track.ramp) return;
  if (movementPresets[name]) return { ...track, show, preset: name };
  if (timing.flash) return { ...track, show: timing.flash === "in", flash: timing.flash };
  if (zoomPresets[name]) return { ...track, show, zoom: name };
  const flight = flightPresets[name];
  if (flight) return { ...track, show, flight };
  const filter = appearanceFilters(show)[name]?.[0];
  if (typeof filter === "string") return { ...track, show, filter };
}

// If any interval cannot be represented, let the caller render the final pose.
export function nativeBuilds(animation: Animation, owner: string, initial: FlightLayer[] = []) {
  const [slide, ...objects] = initial;
  const bases = new Map(objects.map(item => [item.id, { ...item, x: item.x - slide.x, y: item.y - slide.y }]));
  const offsets = new Map<string, Point>();
  const builds: Build[] = [];
  const rows = new Map<string, number[]>();
  // A heading can introduce artwork without a corresponding warp record.
  const introduced: Animation = { ...animation, transitions: {} };
  for (const { id } of objects) {
    const key = animation.introduced[id];
    if (!key) continue;
    const source = animation.transitions[key];
    if (source) introduced.transitions[key] ??= { ...source, changes: { ...source.changes } };
    const step = entrance(introduced, key);
    step.changes[id] = { show: true, ...step.changes[id] };
  }
  for (const frame of animation.sequences[owner] ?? []) {
    const step = introduced.transitions[frame.id] ?? animation.transitions[frame.id] ?? entrance(introduced, frame.id);
    if (step.morphs.length || step.connect.length || step.disconnect.length) return;
    const effects: Effect[] = [];
    const changes = { ...step.changes };
    const markers: Record<string, Change> = {};
    for (const [id, { emphasisTiming, ...rest }] of Object.entries(changes)) {
      if (!emphasisTiming) continue;
      markers[id] = { timing: emphasisTiming };
      changes[id] = rest;
    }
    const turns: Record<string, Change> = {};
    for (const [id, patch] of Object.entries(changes)) {
      if (!patch.rotationTiming) continue;
      const { rotation, rotationTiming, ...primary } = patch;
      changes[id] = primary;
      turns[id] = { rotation, timing: rotationTiming };
      if (!primary.motion && !primary.stretch && primary.x !== undefined && primary.y !== undefined) {
        turns[id].x = primary.x;
        turns[id].y = primary.y;
      }
    }
    const spins = transformTargets(bases, turns, offsets);
    // Only a verified orbit owns both coordinates. Otherwise keep the
    // original translation on its own track alongside the local spin.
    for (const [id, turn] of Object.entries(turns)) {
      const track = spins.has(id) ? changes[id] : turn;
      if (turn.x === undefined) continue;
      delete track.x;
      delete track.y;
    }
    // Visibility and geometry share a clock, but PowerPoint needs a
    // separate command for each. Validate only the remaining transform.
    const flights = effectGroups(objects, changes, "flight");
    const visibility: Record<string, Change> = {};
    for (const [id, patch] of Object.entries(changes)) {
      if (patch.show === undefined && !patch.paragraphs) continue;
      const { show, paragraphs, appear, disappear, ...rest } = patch;
      if (Object.keys(rest).every(key => key === "timing")) continue;
      visibility[id] = { show, paragraphs, appear, disappear };
      changes[id] = rest;
    }
    const transforms = transformTargets(bases, changes, offsets);
    const emphasis = effectGroups(objects, step.changes, "emphasis");
    for (const [target, change] of [...Object.entries(markers), ...Object.entries(visibility), ...Object.entries(changes), ...Object.entries(turns)]) {
      const timing = change === markers[target] || change === turns[target] ? change.timing! : linkTiming(step, target);
      const ramp = timing.ease === "smooth" ? timing.ramp ?? [.5, .5] as [number, number] : undefined;
      const period = legDuration(timing);
      const track = { target, period, ramp, ...(timing.cycles && {cycles:timing.cycles}),
        ...(timing.autoReverse && {autoReverse:true}) };
      // Emphasis can accompany another effect on the same click.
      if ((change === markers[target] || change === changes[target]) && (timing.hue !== undefined || timing.temporaryOpacity !== undefined || timing.blinks)) {
        if (timing.blinks) {
          const period = Math.round(1000 * (timing.duration ?? .6) / timing.blinks);
          effects.push({ target, period, group: emphasis.get(target)?.id, blinks: timing.blinks });
        } else {
          const paint = timing.hue !== undefined ? { hue: timing.hue } : { temporaryOpacity: timing.temporaryOpacity };
          effects.push({ ...track, group: emphasis.get(target)?.id, ...paint });
        }
        if (Object.keys(change).length === 1) continue;
      }
      if (timing.rgb && change.style && Object.keys(change).every(key => key === "style" || key === "timing")) {
        if (!ramp && timing.ease !== "linear") return;
        const text = bases.get(target)?.content?.kind === "text";
        for (const [field, color] of Object.entries(change.style)) {
          const channel = paintChannels.find(c => c.field === field && c.text === text);
          if (!channel || typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) return;
          effects.push({ ...track, paint: { attribute: channel.attribute, color } });
        }
        continue;
      }
      if (change.stretch || (timing.spin && change.x !== undefined)) {
        const transform = (change === turns[target] ? spins : transforms).get(target);
        if (!transform || (!ramp && timing.ease !== "linear")) return;
        effects.push({ ...track, ...transform });
        continue;
      }
      if (timing.spin && change.rotation !== undefined) {
        const base = bases.get(target);
        if (!base || (!ramp && timing.ease !== "linear") || Object.keys(change).some(k => k !== "timing" && k !== "rotation")) return;
        const spin = Math.round(60000 * (change.rotation - (base.rotation ?? 0)));
        effects.push({ ...track, spin });
        if (!timing.autoReverse) bases.set(target, { ...base, rotation: change.rotation });
        continue;
      }
      if (change.motion || change.x !== undefined || change.y !== undefined) {
        const base = bases.get(target);
        if (!base || (!ramp && timing.ease !== "linear") ||
            Object.keys(change).some(k => !["x", "y", "motion", "timing"].includes(k))) return;
        const start = offsets.get(target) ?? { x: 0, y: 0 };
        const end = {
          x: typeof change.x === "number" ? change.x - base.x : start.x,
          y: typeof change.y === "number" ? change.y - base.y : start.y,
        };
        const path = writeMotionPath(start, end, slide, change.motion);
        effects.push({ ...track, path });
        offsets.set(target, timing.autoReverse ? {
          x: start.x + (change.motion ? motionOffset(change.motion, 0, "x") : 0),
          y: start.y + (change.motion ? motionOffset(change.motion, 0, "y") : 0),
        } : end);
        continue;
      }
      if (Object.keys(change).some(key => !["show", "appear", "disappear", "timing", "paragraphs"].includes(key))) return;
      const { show } = change;
      if (change.paragraphs) {
        if (show !== undefined) return;
        const prior = rows.get(target) ?? animation.transitions[owner]?.changes[target]?.paragraphs;
        for (const [paragraph, value] of change.paragraphs.entries()) {
          if (value !== 0 && value !== 1) return;
          if ((prior?.[paragraph] ?? 1) === value) continue;
          const effect = visibilityEffect(track, !!value, change, timing);
          if (!effect) return;
          effects.push({ ...effect, paragraph });
        }
        if (!timing.autoReverse) rows.set(target, change.paragraphs);
      } else if (show !== undefined) {
        const effect = visibilityEffect(track, show, change, timing);
        if (!effect) return;
        if (effect.flight || effect.zoom || effect.preset || effect.filter) effect.group = flights.get(target)?.id;
        effects.push(effect);
      } else return;
    }
    for (const effect of effects) {
      const patch = step.changes[effect.target];
      const marker = effect.blinks || effect.hue !== undefined || effect.temporaryOpacity !== undefined;
      const clock = marker ? patch.emphasisTiming : effect.spin !== undefined ? patch.rotationTiming : undefined;
      const offset = (clock ?? patch.timing)?.offset;
      if (offset) effect.offset = offset;
    }
    builds.push({ delay: Math.round(frame.delay * 1000), automatic: frame.automatic, effects });
  }
  return builds;
}

function parallel(parent: Element, id: number, delay: number | string) {
  const time = add(add(parent, "par"), "cTn", { id, fill: "hold" });
  add(add(time, "stCondLst"), "cond", { delay });
  return time;
}

function behaviorFor(command: Element, id: number, spid: number, dur: number, fill: "hold" | "remove", paragraph?: number) {
  const behavior = add(command, "cBhvr");
  const duration = add(behavior, "cTn", { id, dur, fill });
  const target = add(add(behavior, "tgtEl"), "spTgt", { spid });
  if (paragraph !== undefined) add(add(target, "txEl"), "pRg", { st: paragraph, end: paragraph });
  return { behavior, duration };
}

function visibility(parent: Element, show: boolean) {
  add(parent, "strVal", { val: show ? "visible" : "hidden" });
}

function colorCommand(commands: Element, id: number, spid: number, period: number, channel: typeof paintChannels[number], space: "rgb" | "hsl") {
  const command = add(commands, "animClr", { clrSpc: space, dir: "cw" });
  const { behavior } = behaviorFor(command, id, spid, period, "hold");
  if (channel.text) behavior.setAttribute("override", "childStyle");
  add(add(behavior, "attrNameLst"), "attrName").textContent = channel.attribute;
  return command;
}

function setAttributeValue(commands: Element, id: number, spid: number, period: number, name: string, value: string | number, hold: boolean) {
  const set = add(commands, "set");
  const { behavior } = behaviorFor(set, id, spid, period, hold ? "hold" : "remove");
  add(add(behavior, "attrNameLst"), "attrName").textContent = name;
  add(add(set, "to"), "strVal", { val: value });
}

function setVisibility(commands: Element, id: number, spid: number, show: boolean, delay: number, paragraph?: number, flashDuration?: number) {
  const set = add(commands, "set");
  const { behavior, duration } = behaviorFor(set, id, spid, flashDuration ?? 1, flashDuration ? "remove" : "hold", paragraph);
  add(add(duration, "stCondLst"), "cond", { delay });
  add(add(behavior, "attrNameLst"), "attrName").textContent = "style.visibility";
  visibility(add(set, "to"), show);
}

function writeTransformAxis(commands: Element, clock: number, id: number, effect: Effect, axis: Axis) {
  const command = add(commands, "anim", { calcmode: "lin", valueType: "num" });
  const { behavior } = behaviorFor(command, clock, id, effect.period, effect.show ? "hold" : "remove", effect.paragraph);
  if (effect.flight) behavior.setAttribute("additive", "base");
  add(add(behavior, "attrNameLst"), "attrName").textContent = "ppt_" + axis;
  const values = add(command, "tavLst");
  const samples = axisSamples(effect, axis);
  for (const [i,{val,fmla}] of samples.entries()) {
    const key = add(values, "tav", { tm: Math.round(i*100000/(samples.length-1)), ...(fmla && { fmla }) });
    add(add(key,"val"), typeof val === "number" ? "fltVal" : "strVal", { val });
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
    // A timed parallel container holds the slide without targeting any artwork.
    const leader = build.automatic ? "afterEffect" : "clickEffect";
    if (!build.effects.length) {
      const hold = parallel(effects, next++, build.delay);
      hold.setAttribute("nodeType", leader);
      hold.setAttribute("dur", "0");
      continue;
    }
    // Each matching member carries the whole set of group effects.
    // Emit every effect from the first member and skip its siblings.
    const representatives = new Map<string, string>();
    for (const [index, effect] of build.effects.entries()) {
      // Interleaved groups may have been flattened to preserve stacking.
      const group = effect.group && ids.has(effect.group) ? effect.group : undefined;
      if (group) {
        if (!representatives.has(group)) representatives.set(group, effect.target);
        if (representatives.get(group) !== effect.target) continue;
      }
      const id = ids.get(group ?? effect.target);
      if (!id) throw new Error("missing_animation_target");
      const clock = parallel(effects, next++, build.delay + Math.round((effect.offset ?? 0) * 1000));
      clock.setAttribute("nodeType", index ? "withEffect" : leader);
      writeCycles(clock, effect);
      if (effect.ramp) {
        clock.setAttribute("accel", String(Math.round(effect.ramp[0] * 100000)));
        clock.setAttribute("decel", String(Math.round(effect.ramp[1] * 100000)));
      }
      const spin = effect.spin !== undefined;
      clock.setAttribute("presetClass", effect.path ? "path" : spin || effect.grow || effect.blinks ? "emph" : effect.show ? "entr" : "exit");
      clock.setAttribute("presetID", effect.path ? "0" : spin ? "8" : effect.blinks ? "35" : "1");
      clock.setAttribute("presetSubtype", "0");
      const commands = add(clock, "childTnLst");
      if (effect.paragraph !== undefined) {
        text.add(id);
        clock.setAttribute("grpId", "0");
      }
      if (effect.hue !== undefined) {
        clock.setAttribute("presetClass", "emph");
        for (const channel of [paintChannels[2], paintChannels[0], paintChannels[1]]) {
          const command = colorCommand(commands, next++, id, effect.period, channel, "hsl");
          add(add(command, "by"), "hsl", { s: 0, l: 0 });
        }
        if (!writeHue(clock, effect.hue)) throw new Error("invalid_animation_color");
        setAttributeValue(commands, next++, id, effect.period, "fill.type", "solid", true);
        continue;
      }
      if (effect.paint || effect.temporaryOpacity !== undefined) {
        clock.setAttribute("presetClass", "emph");
        const channel = paintChannels.find(c => c.attribute === effect.paint?.attribute);
        if (channel && effect.paint) {
          clock.setAttribute("presetID", String(channel.preset));
          clock.setAttribute("presetSubtype", "2");
          const command = colorCommand(commands, next++, id, effect.period, channel, "rgb");
          property(add(command, "to"), "srgbClr", []).setAttribute("val", effect.paint.color.slice(1));
          for (const [name, value] of channel.enable) {
            setAttributeValue(commands, next++, id, effect.period, name, value, true);
          }
        } else if (effect.temporaryOpacity !== undefined) {
          clock.setAttribute("presetID", "9");
          clock.removeAttribute("fill");
          setAttributeValue(commands, next++, id, effect.period, "style.opacity", effect.temporaryOpacity, false);
          const filter = add(commands, "animEffect", { filter: "image" });
          if (!writeOpacity(clock, effect.temporaryOpacity)) throw new Error("invalid_animation_opacity");
          behaviorFor(filter, next++, id, effect.period, "remove").behavior.setAttribute("rctx", "IE");
        } else throw new Error("invalid_animation_color");
        continue;
      }
      if (effect.preset || effect.flight || effect.zoom) {
        const transform = effect.preset && movementPresets[effect.preset];
        const zoom = effect.zoom && zoomPresets[effect.zoom];
        const preset = transform ? transform.id : effect.zoom === "zoomFade" ? 53 : zoom ? 23 : 2;
        const subtype = transform ? transform.subtype : zoom ? zoom[effect.show ? "enter" : "exit"] : effect.flight!;
        clock.setAttribute("presetID", String(preset));
        clock.setAttribute("presetSubtype", String(subtype));
        if (effect.show) setVisibility(commands, next++, id, true, 0, effect.paragraph);
        const axes: Axis[] = [];
        if (preset === 12) axes.push(subtype & 10 ? "x" : "y");
        else if (zoom) {
          axes.push("w", "h");
          if (zoom.origin === "center" || (zoom.origin && effect.show)) axes.push("x");
          if (zoom.origin) axes.push("y");
        } else {
          if (preset !== 19 && !(preset === 17 && (subtype === 5 || subtype === 10))) axes.push("x", "y");
          if (preset === 17 || preset === 19 || preset === 15) axes.push("w", "h");
        }
        for (const axis of axes) writeTransformAxis(commands, next++, id, effect, axis);
        if (preset === 12 || preset === 53) {
          const wipe = subtype === 1 ? "wipeBottom" : subtype === 2 ? "wipe" : subtype === 4 ? "wipeTop" : "wipeRight";
          const filter = preset === 53 ? "fade" : appearanceFilters(!!effect.show)[wipe][0];
          const mask = add(commands, "animEffect", { transition: effect.show ? "in" : "out", filter });
          behaviorFor(mask, next++, id, effect.period, "remove", effect.paragraph);
        }
        if (!effect.show) setVisibility(commands, next++, id, false, effect.period - 1, effect.paragraph);
        continue;
      }
      if (effect.filter) {
        const { filter, period, ramp } = effect;
        const show = !!effect.show;
        setVisibility(commands, next++, id, show, 0, effect.paragraph);
        if (!writeFilter(clock, {show, filter, period, ramp}, next++)) throw new Error("unknown_animation_filter");
        continue;
      }
      if (effect.grow) {
        clock.setAttribute("presetID", "6");
        const command = add(commands, "animScale");
        behaviorFor(command, next++, id, effect.period, "hold");
        const [x,y] = effect.grow.map(n => Math.round(n * 100000));
        add(command, "by", { x, y });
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
      if (effect.flash) clock.setAttribute("presetID", "11");
      if (effect.flash === "in") {
        setVisibility(commands, next++, id, true, 0, effect.paragraph, effect.period);
        continue;
      }
      if (effect.blinks || effect.flash === "out") {
        const command = add(commands, "anim", { calcmode: "discrete", valueType: "str" });
        const { behavior } = behaviorFor(command, next++, id, effect.period, "hold");
        add(add(behavior, "attrNameLst"), "attrName").textContent = "style.visibility";
        if (effect.blinks) clock.setAttribute("repeatCount", String(effect.blinks * 1000));
        const values = add(command, "tavLst");
        visibility(add(add(values, "tav", { tm: 0 }), "val"), false);
        visibility(add(add(values, "tav", { tm: 50000 }), "val"), true);
        if (effect.flash) setVisibility(commands, next++, id, false, effect.period-1, effect.paragraph);
        continue;
      }
      setVisibility(commands, next++, id, !!effect.show, 0, effect.paragraph);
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
