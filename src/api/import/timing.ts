import { effectCommand, effectSpan, scheduleTrigger, textSpan } from "./build-schedule";
import { BuildClock } from "./build-clock";
import { rowRange } from "../cels/text-steps";
import { equivalent } from "../equivalent";
import { emphasisKind, emphasisKinds } from "../cels/author";
import type { TextRun } from "../style";
import { applyTextVisibility, type TextBuild } from "./text-visibility";
import { characterSpan, paragraphSpan, textBuildSpan } from "./paragraphs";
import { pageField } from "../page-number";
import { defaultSlideTiming } from "../cels/slide-effect";
import { eased, linkProgress, setLinkTiming } from "../cels/timing";
import { clockSpeed, effectClocks, movementPresets, zoomPresets, flightPresets } from "./powerpoint-motion";
import { paintDestination, formatTextRange, textEmphasis, opacityValue, emphasisActions } from "./emphasis";
import { spinPoses } from "../cels/group-motion";
import { scaledBox, scalePivot, type Growth, type Scalable } from "../cels/growth";
import { entrance, slideEffects, type Animation, type Change, type Keyframe, type Timing } from "../animation";
import type { Layer, Sheet } from "./deck";
import type { Drawing } from "./drawing";
import { appearanceFilters } from "./filters";
import { motionTravel } from "../cels/motion-travel";
import { motionLine, motionPoint, motionRest, readMotionPath } from "./motion";
import { child, first, num, percentage, timingNamespace } from "./xml";

export type Page = { sheet: Sheet; drawing: Drawing; transition?: Element; alternatives?: Element[] };

export type EffectMap = Record<string, { node: string; spin?: boolean; emphasis?: boolean; targets: string[] }[]>;

// Spin and another effect can target the same shape in either XML order.
function combineEffect(previous: Change | undefined, next: Change): Change {
  if (!previous) return next;
  const combined = { ...previous, ...next };
  if (next.timing?.spin && !previous.timing?.spin) {
    combined.timing = previous.timing;
    combined.rotationTiming = next.timing;
  } else if (previous.timing?.spin && !next.timing?.spin) {
    combined.rotationTiming = previous.timing;
  } else if (previous.timing && next.timing) {
    // A simultaneous marker shares the motion only when both progress together.
    const added = emphasisKind(next.timing);
    const existing = emphasisKind(previous.timing);
    const key = added ?? existing;
    if (key) {
      const marker = added ? next.timing : previous.timing;
      const primary = added ? previous.timing : next.timing;
      if (marker.ease === primary.ease && equivalent(marker.ramp, primary.ramp) && equivalent(marker.rampRange, primary.rampRange) &&
          marker.duration === primary.duration && marker.offset === primary.offset &&
          marker.cycles === primary.cycles && marker.autoReverse === primary.autoReverse) {
        combined.timing = { ...primary, [key]: marker[key], ...(marker.absoluteOpacity && { absoluteOpacity: true }) };
      } else {
        combined.timing = { ...primary };
        for (const field of emphasisKinds) delete combined.timing[field];
        combined.emphasisTiming = marker;
      }
    } else if (previous.timing.rgb) combined.timing = { ...next.timing, rgb: true };
  }
  return combined;
}

type TransformPose = Scalable & { id: string };

// Sibling effects compose at full travel even when the first one reverses.
// Only the settled geometry is inherited by the next click.
function composeTransform<T extends Partial<Scalable>>(
  items: TransformPose[], settled: Map<string, TransformPose>, peaks: Map<string, TransformPose>,
  progress: number, transform: (group: TransformPose[], phase: number) => T[],
) {
  const group = items.some(item => peaks.has(item.id)) ? items.map(item => peaks.get(item.id) ?? item) : items;
  const changes = transform(group, 1);
  if (progress !== 1 || group !== items) {
    group.forEach((item, i) => peaks.set(item.id, { ...item, ...changes[i] }));
  }
  if (progress !== 0) {
    const resting = group === items && progress === 1 ? changes : transform(items, progress);
    items.forEach((item, i) => settled.set(item.id, { ...item, ...resting[i] }));
  }
  return changes;
}

export function builds(data: Animation, page: Page, root: Element) {
  const owner = page.sheet.id;
  const effects: EffectMap = {};
  let frame: Keyframe | undefined;
  const textRuns = new Map<string, TextRun[]>();
  const paragraphs = new Set<string>();
  const inline = new Map<Layer, TextBuild[]>();
  const visibleAtStart = new Set<string>();
  const opacities = new Map<string, number>();
  const angles = new Map(page.drawing.targetAngles);
  const spinStarts = new Map<Element, number>();
  const poses = new Map<string, TransformPose>();
  const peaks = new Map<string, TransformPose>();
  const offsets = new Map<string, { x: number; y: number }>();
  // A whole-object build overrides the paragraph index on its visibility commands.
  const wholeLabels = new Set(Array.from(root.getElementsByTagNameNS("*","bldP"))
    .filter(build => (build.getAttribute("build") ?? "whole") === "whole")
    .map(build => build.getAttribute("spid") + "/" + build.getAttribute("grpId")));
  const commands = Array.from(root.getElementsByTagNameNS("*","cTn"))
    .filter(node => node.getAttribute("nodeType")?.endsWith("Effect"))
    .flatMap(node => {
      const type = node.getAttribute("nodeType");
      // Only the first command owns the trigger. Keep each command's local clock.
      const commands = emphasisActions(node);
      if (commands.length) return commands.map((action, index) => ({
        node, action, type:index ? "withEffect" : type, clock:child(child(action,"cBhvr"),"cTn"),
      }));
      return [{node, action:node, type, clock:effectClocks(node)[0]}];
    })
    .flatMap(({node, action, type, clock}) => {
      const wait = num(first(child(node,"stCondLst"),"cond"),"delay")
        + num(first(child(clock,"stCondLst"),"cond"),"delay") / clockSpeed(node);
      const target = first(action,"spTgt");
      const shape = target?.getAttribute("spid") ?? "";
      const member = child(child(target, "graphicEl"), "dgm")?.getAttribute("id");
      const chart = child(child(target,"graphicEl"),"chart");
      const marks = chart && page.drawing.chartTargets.get(shape);
      const series = num(chart,"seriesIdx",-1), category = num(chart,"categoryIdx",-1);
      const targets = marks && (series >= 0 || category >= 0)
        ? Array.from(marks).filter(([,p]) => (series < 0 || series === p.series) && (category < 0 || category === p.category)).map(([layer]) => layer)
        : (member && page.drawing.diagramTargets.get(shape)?.get(member)) || page.drawing.targets.get(shape);
      const background = child(target,"bg");
      const kind = node.getAttribute("presetClass");
      const visibility = kind === "entr" || kind === "exit";
      const selection = first(target,"pRg") ?? first(target,"charRg");
      const whole = visibility && selection && wholeLabels.has(shape + "/" + node.getAttribute("grpId"));
      const range = whole ? undefined : selection;
      // Resolve all targets first so a whole-label exit and a later
      // paragraph entrance share the same row or character visibility.
      let layers = targets;
      if (selection && visibility && targets) {
        layers = [];
        for (const layer of targets) {
          if (layer.content.kind !== "text") continue;
          if (range?.localName === "charRg") {
            const { text } = layer.content;
            const [from, to] = characterSpan(range, page.drawing.textPositions.get(layer.id), text.length);
            if (from >= to) continue;
            const startsRow = !from || text[from-1] === "\n" || /^\t+$/.test(text.slice(text.lastIndexOf("\n", from-1)+1, from));
            const endsRow = to === text.length || text[to] === "\n" || text[to-1] === "\n";
            if (!(startsRow && endsRow)) inline.set(layer, []);
          }
          if (range) paragraphs.add(layer.id);
          layers.push(layer);
        }
      }
      const command = {node, action, clock, type, wait, target, shape, targets:layers, range, background, kind};
      const phases: (typeof command & { split?: boolean; restore?: Layer[] })[] = [];
      // A filled shape fading by letter or word builds its backing first.
      // The label starts after the entire preceding group, so subsequent
      // simultaneous effects count their delays from the label's trigger.
      const label = layers?.[layers.length - 1];
      const filledLabel = visibility && !background && layers && layers.length > 1 && label?.content.kind === "text" &&
        page.drawing.labels.get(layers[0].id) === label.content.text &&
        layers.every(layer => equivalent(layer.groups, label.groups));
      const fade = filledLabel && first(node, "animEffect")?.getAttribute("filter") === "fade";
      const span = fade ? effectSpan(command, true) : undefined;
      if (span?.stagger && layers && label) {
        const backing = layers.slice(0, -1);
        // After a reversed entrance the background reappears with the text.
        const restore = span.reverse && kind === "entr" && Number.isInteger(span.repeat) ? backing : undefined;
        phases.push({ ...command, targets: backing, split: true },
          { ...command, targets: [label], type: "afterEffect", split: true, restore });
      } else phases.push(command);
      return phases;
    });
  const tracks = [];
  const movingHere = new Set<string>();
  for (let i = 0; i < commands.length;) {
    const start = i++;
    while (commands[i]?.type === "withEffect") i++;
    const siblings = commands.slice(start, i).map(command => {
      const { range, targets, kind } = command;
      const layer = targets?.length === 1 && targets[0];
      if (!range || !layer || layer.content.kind !== "text" ||
          (kind !== "entr" && kind !== "exit")) return command;
      const textBounds = textBuildSpan(range, page.drawing.textPositions.get(layer.id), layer.content.text);
      return { ...command, textBounds };
    });
    for (const track of scheduleTrigger(siblings)) tracks.push(track);
  }
  const timeline = new BuildClock(data, owner);
  const merged = new Set<string>();
  let earliest = 0;
  for (const [index, track] of tracks.entries()) {
    const {node, action, type, wait, target, shape, targets, range, background, kind} = track;
    const color = kind === "emph" ? effectCommand(action, "animClr") : undefined;
    const set = kind === "emph" && !color ? effectCommand(action, "set") : undefined;
    const destination = paintDestination(color ?? set);
    const channel = destination?.channel;
    const format = set && textEmphasis(set);
    const layers = channel ? targets?.filter(layer => (layer.content.kind === "text") === channel.text)
      : range || format ? targets?.filter(layer => layer.content.kind === "text")
      : background ? targets?.filter(layer => layer.content.kind !== "text") : targets;
    const hold = !target && (type === "clickEffect" || type === "afterEffect") &&
      node.getAttribute("dur") === "0" && !child(node, "childTnLst");
    if (!frame || type !== "withEffect") {
      // PowerPoint counts every sibling's delay from the same click.
      peaks.clear();
      movingHere.clear();
      earliest = wait;
      for (let i=index; i === index || tracks[i]?.type === "withEffect"; i++) {
        earliest = Math.min(earliest, tracks[i].wait);
        const sibling = tracks[i];
        if (sibling.kind === "path" || sibling.pass ||
            ((sibling.targets?.length ?? 0) > 1 && effectCommand(sibling.action, "animRot"))) {
          for (const layer of sibling.targets ?? []) movingHere.add(layer.id);
        }
      }
      frame = timeline.advance(earliest, type !== "clickEffect", track.continuation ? frame : undefined);
    }
    const key = set && (format || channel?.text) && layers
      ? timeline.styleKey(frame, layers.map(layer => layer.id), movingHere) : frame.id;
    if (key !== frame.id) merged.add(frame.id);
    const step = entrance(data, key);
    if (track.restore && !track.continuation) {
      for (const layer of track.restore) timeline.restart(frame, layer.id, { show: true });
    }
    // Independently editable phases cannot both overwrite one source clock.
    const source = !track.pass && !track.split && node.getAttribute("id");
    // A click on a transparent background still starts its simultaneous effects.
    if (!targets && !hold) throw new Error("missing_animation_target");
    const spin = effectCommand(action, "animRot");
    const scale = effectCommand(action, "animScale");
    const preset = num(node,"presetID");
    const hsl = kind === "emph" && [21,22,23].includes(preset) ? child(child(color, "by"), "hsl") : undefined;
    const opacity = kind === "emph" && preset === 9 && first(node, "attrName")?.textContent === "style.opacity";
    const blink = kind === "emph" && preset === 35;
    if (source) {
      const entries = effects[key] ??= [];
      const previous = action === node ? undefined : entries.find(entry => entry.node === source);
      const ids = layers?.map(layer => layer.id) ?? [];
      if (previous) previous.targets = [...new Set([...previous.targets, ...ids])];
      else entries.push({ node: source, targets: ids, ...(spin && ids.length && { spin: true }),
        ...((hsl || opacity || blink) && { emphasis: true }) });
    }
    if (!layers?.length) continue;
    const transform = !!hsl || (!!channel && !set) || kind === "path" || (kind === "emph" && !!(scale || spin));
    const repeatable = transform || kind === "entr" || kind === "exit" || (kind === "emph" && preset === 9);
    const { instant, reverse, repeat, duration, a, b, stagger, textSteps } = track.pass ?? effectSpan(track, repeatable || blink);
    const travel: Timing = a >= 0 && b >= 0 && a+b > 0 && a+b <= 1
      ? { ease: "smooth", ramp: [a, b], duration } : { ease: "linear", duration };
    const fraction = track.pass?.fraction ?? 1;
    const amount = eased(travel, fraction);
    if (fraction < 1 && travel.ease === "smooth") travel.rampRange = [0, fraction];
    if (wait > earliest) travel.offset = (wait-earliest)/1000;
    if (repeatable && repeat > 0 && repeat !== 1) travel.cycles = repeat;
    if (reverse) travel.autoReverse = true;
    const rest = linkProgress(travel, 1, duration);
    if (hsl) {
      // DrawingML describes a destination and a direction. Store signed travel.
      const angle = num(hsl, "h");
      const direction = color?.getAttribute("dir") === "ccw" ? -1 : 1;
      const circle = 360 * 60000;
      const remainder = angle * direction % circle;
      const distance = remainder || (angle ? circle : 0);
      const hue = direction * (distance < 0 ? distance + circle : distance) / 60000;
      for (const {id} of layers) {
        step.changes[id] = combineEffect(step.changes[id], {timing: {...travel, hue}});
      }
      continue;
    }
    const textTiming = (base: Timing, text: string, from = 0, to = text.length): Timing => {
      if (!stagger) return base;
      const span = textSteps ? { textSteps } : textSpan(stagger, duration, text, from, to);
      return span ? { ...base, ...span, ease: base.ease === "cut" ? "linear" : base.ease } : base;
    };
    if (channel || format) {
      const paint = destination ? page.drawing.palette.paint(destination.target, "") : undefined;
      if (channel && !paint) throw new Error("invalid_animation_color");
      const marks = format?.font ? { font: page.drawing.palette.font(format.font) } : format ?? { fill: paint };
      for (const {id, content, style: base} of layers) {
        // Spin and emphasis can run on their own clocks. Keep the switch
        // instant even when its sibling was read first and reverses later.
        const prior = step.changes[id];
        const shared = prior?.timing && !prior.timing.spin && (!emphasisKind(prior.timing) || prior.motion || prior.stretch)
          ? prior.timing : undefined;
        let timing: Timing = set ? shared ?? { ...travel, ease: "cut" } : { ...travel, rgb: true };
        const style: Record<string, unknown> = { ...step.changes[id]?.style as object };
        // Discrete text colors share the same snapshots as bold and italic.
        // A whole-label switch can precede another switch on just one word.
        const inlineStyle = range || set || stagger;
        if (channel && (!channel.text || !inlineStyle)) style[channel.field] = paint;
        if ((channel?.text || format) && content.kind === "text") {
          const runs = textRuns.get(id) ?? base?.typography?.runs ?? [];
          let next: TextRun[] | undefined;
          const [from, to] = textBuildSpan(range, page.drawing.textPositions.get(id), content.text);
          if (inlineStyle) {
            if (from >= to) continue;
            next = formatTextRange(runs, from, to, marks);
            if (stagger) {
              timing = textTiming(set ? { ...travel, ease: "linear" } : timing, content.text, from, to);
            }
          } else if (runs.some(run => run.fill)) {
            next = runs.map(run => run.fill ? { ...run, fill: paint } : run);
          }
          if (next) {
            style.typography = { runs: next };
            if (!reverse) textRuns.set(id, next);
          }
        }
        step.changes[id] = combineEffect(step.changes[id], { style, timing });
      }
      continue;
    }
    if (opacity) {
      const temporaryOpacity = num(opacityValue(node), "val", -1);
      if (!(temporaryOpacity >= 0 && temporaryOpacity <= 1)) throw new Error("invalid_animation_opacity");
      // A set replaces the current alpha. Its own clock determines the resting pose.
      const fill = child(child(set, "cBhvr"), "cTn")?.getAttribute("fill");
      const held = fill === "hold" || fill === "freeze";
      for (const {id} of layers) {
        if (held) opacities.set(id, temporaryOpacity);
        step.changes[id] = combineEffect(step.changes[id], {
          ...(held && { opacity: temporaryOpacity }),
          timing: { ...travel, temporaryOpacity, ...(set && { absoluteOpacity: true }) },
        });
      }
      continue;
    }
    const targetSize = child(scale, "to");
    const size = targetSize ?? child(scale, "by");
    if (kind === "emph" && size) {
      const factor: Growth = [percentage(size, "x", 1), percentage(size, "y", 1)];
      if (factor.some(n => !Number.isFinite(n) || n <= 0)) throw new Error("invalid_animation_scale");
      const items = layers.map(layer => poses.get(layer.id) ?? layer);
      const boxes = composeTransform(items, poses, peaks, rest, (group, phase) => {
        const pivot = scalePivot(group);
        return group.map((item, index) => {
          const [sx, sy] = item.stretch ?? [1,1];
          const [baseX, baseY] = layers[index].stretch ?? [1,1];
          return scaledBox(item, pivot, targetSize ? [factor[0]*baseX/sx, factor[1]*baseY/sy] : factor, phase);
        });
      });
      for (const [i, {id}] of layers.entries()) {
        const box = boxes[i];
        const offset = offsets.get(id);
        if (offset) { box.x += offset.x; box.y += offset.y; }
        step.changes[id] = combineEffect(step.changes[id], { ...box, timing: travel });
      }
      continue;
    }
    if (kind === "emph" && spin && (spin.hasAttribute("by") || spin.hasAttribute("to"))) {
      const items = layers.map(layer => poses.get(layer.id) ?? layer);
      // Absolute angles belong to the whole target. Its children can have
      // different local rotations, including a caption on a rotated shape.
      const angle = items.length === 1 ? items[0].rotation ?? 0 : angles.get(shape) ?? 0;
      // Each repeat starts at the original angle, even for absolute targets.
      const origin = spinStarts.get(spin) ?? angle;
      if (track.pass) spinStarts.set(spin, origin);
      const start = track.pass?.restart ? origin : angle;
      if (track.pass?.restart) {
        const reset = items.length > 1 ? spinPoses(items, start - angle) : undefined;
        for (const [i,item] of items.entries()) {
          const pose = reset?.[i], offset = offsets.get(item.id);
          items[i] = { ...item, ...pose, rotation: pose?.rotation ?? start };
          timeline.restart(frame, item.id, pose ? {
            rotation:pose.rotation, x:pose.x + (offset?.x ?? 0), y:pose.y + (offset?.y ?? 0),
          } : { rotation:start }, pose && { x:pose.x - item.x, y:pose.y - item.y });
        }
      }
      const end = spin.hasAttribute("by") ? origin + num(spin, "by") / 60000 : num(spin, "to") / 60000;
      const turn = ((track.pass?.returning ? origin : end) - start) * amount;
      if (items.length > 1) angles.set(shape, start + turn * rest);
      const turns = composeTransform(items, poses, peaks, rest, (group, phase) => spinPoses(group, turn * phase));
      for (const [i, item] of items.entries()) {
        const { id } = item;
        const pose = turns[i];
        const change: Change = { rotation: pose.rotation, timing: { ...travel, spin: true } };
        // Compose authored endpoints before reversals restore the resting pose.
        if (items.length > 1) {
          const prior = step.changes[id];
          const offset = offsets.get(id);
          change.x = pose.x + (prior?.motion && typeof prior.x === "number" ? prior.x - item.x : offset?.x ?? 0);
          change.y = pose.y + (prior?.motion && typeof prior.y === "number" ? prior.y - item.y : offset?.y ?? 0);
          const departure = prior?.motion && timeline.departures.get(id);
          timeline.departures.set(id, { member:layers[i], rotation:item.rotation ?? 0,
            x:departure ? departure.x : item.x + (offset?.x ?? 0),
            y:departure ? departure.y : item.y + (offset?.y ?? 0) });
        } else {
          const { x, y } = timeline.departures.get(id) ?? item;
          timeline.departures.set(id, { x, y, rotation: start });
        }
        step.changes[id] = combineEffect(step.changes[id], change);
      }
      continue;
    }
    if (kind === "path") {
      const move = first(node, "animMotion");
      const path = move?.getAttribute("path")?.trim();
      const curve = path ? readMotionPath(path, page.sheet) : undefined;
      const from = child(move, "from"), to = child(move, "to"), by = child(move, "by");
      const destination = to ?? by;
      const origin = { x: 0, y: 0 };
      for (const { id, x, y } of layers) {
        const previous = offsets.get(id) ?? origin;
        let nodes = curve;
        if (!path && destination) {
          const { x, y } = from ? motionPoint(from, page.sheet, origin) : previous;
          const start = { x, y, incoming: origin };
          nodes = motionLine(start, motionPoint(destination, page.sheet, to ? origin : start));
        }
        // An empty path still occupies its clock and holds the preceding pose.
        if (!nodes && move && !path && !destination) nodes = motionLine(previous, previous);
        if (!nodes) throw new Error("unsupported_motion_path");
        const end = nodes[nodes.length - 1];
        const motion = motionTravel(nodes, page.sheet, previous);
        if (!motion) throw new Error("invalid_motion_path");
        const prior = step.changes[id];
        const pose = poses.get(id);
        step.changes[id] = combineEffect(prior, {
          x: (typeof prior?.x === "number" ? prior.x - previous.x : pose?.x ?? x) + end.x,
          y: (typeof prior?.y === "number" ? prior.y - previous.y : pose?.y ?? y) + end.y,
          motion, timing: travel,
        });
        const departure = timeline.departures.get(id);
        if (!prior?.timing?.spin || !departure?.member) {
          timeline.departures.set(id, { ...departure, x: (pose?.x ?? x) + previous.x, y: (pose?.y ?? y) + previous.y });
        }
        offsets.set(id, motionRest(previous, end, motion, rest));
      }
      continue;
    }
    // Even an inert filter can delay the next build. Keep its interval on
    // the slide so it cannot displace a simultaneous object animation.
    if (kind === "emph" && !blink) {
      const end = duration + (travel.offset ?? 0);
      if (end > (step.changes[owner]?.timing?.duration ?? .001)) {
        step.changes[owner] = { timing: { ease: "linear", duration: end } };
      }
      continue;
    }
    const filter = first(node, "animEffect")?.getAttribute("filter");
    const subtype = num(node, "presetSubtype");
    const transformName = kind === "entr" || kind === "exit" ? Object.keys(movementPresets).find(name =>
      movementPresets[name].id === preset && movementPresets[name].subtype === subtype) : undefined;
    const zoom = preset === 53 && filter === "fade" ? "zoomFade"
      : preset === 23 && !filter ? Object.keys(zoomPresets).find(name =>
        zoomPresets[name][kind === "exit" ? "exit" : "enter"] === num(node, "presetSubtype")) : undefined;
    const flight = preset === 2 && !filter
      ? Object.keys(flightPresets).find(key => flightPresets[key] === num(node, "presetSubtype"))
      : undefined;
    for (const layer of layers) {
      const {id,content} = layer;
      if (blink) {
        step.changes[id] = combineEffect(step.changes[id], {timing:{...travel,ease:"linear",blinks:repeat}});
        continue;
      }
      const show = kind !== "exit";
      // Flash Once is visible only during the interval. An ordinary
      // entrance would incorrectly leave the shape on the next build.
      if (preset === 11 && (kind === "entr" || kind === "exit") && !range) {
        if (show && !visibleAtStart.has(id)) (entrance(data,owner).changes[id] ??= {}).show = false;
        if (!show) visibleAtStart.add(id);
        step.changes[id] = combineEffect(step.changes[id], {
          show: false, timing: { ...travel, flash: show ? "in" : "out" },
        });
        continue;
      }
      const baseTiming = duration <= .001 || instant ? { ...travel, ease: "cut" } : travel;
      const mapped = Object.entries(appearanceFilters(show)).find(([, [name]]) => name === filter);
      const effect = transformName ?? zoom ?? flight ?? mapped?.[0] ?? (preset === 1 ? "instant" : preset === 22 ? "wipe" : preset === 23 ? "scale" : "fade");
      if (paragraphs.has(id) && content.kind === "text") {
        const lines = content.text.split("\n");
        const builds = inline.get(layer);
        if (builds) {
          const [from, to] = textBuildSpan(range, page.drawing.textPositions.get(id), content.text);
          if (from >= to) continue;
          const timing = textTiming({ ...baseTiming, rgb: true }, content.text, from, to);
          if (track.pass?.restart) {
            const reset = timeline.restart(frame, id, {});
            builds.push({ frame:reset, from, to, show:!show });
          }
          if (effect === "fade" && track.pass) {
            timeline.departures.set(id, { x:layer.x, y:layer.y, inline:builds });
            if (fraction < 1 && timing.textSteps) timing.textSteps = { ...timing.textSteps, fadeRange:[0,amount] };
          }
          builds.push({ frame:frame.id, from, to, show, ...(fraction < 1 && { phase:[0,amount] }) });
          step.changes[id] = combineEffect(step.changes[id], {timing, [show ? "appear" : "disappear"]:effect});
          continue;
        }
        const rows = step.changes[id]?.paragraphs ?? lines.map(():number => -1);
        const initial = entrance(data,owner).changes[id] ??= {};
        initial.paragraphs ??= rows.map(() => 1);
        const [firstRow, limit] = range
          ? paragraphSpan(range, page.drawing.textPositions.get(id), lines) : [0, rows.length];
        for (let i = firstRow; i < limit; i++) {
          const row = id + "/" + i;
          if (show && !visibleAtStart.has(row)) initial.paragraphs[i] = 0;
          if (!show) visibleAtStart.add(row);
          rows[i]=Number(show);
        }
        const timing = stagger ? textTiming(baseTiming, content.text, ...rowRange(lines, firstRow, limit)) : baseTiming;
        if (effect === "fade" && !step.changes[id]) {
          const before = rows.map((_, i) => i >= firstRow && i < limit ? Number(!show) : -1);
          timeline.departures.set(id, { x:layer.x, y:layer.y, paragraphs:before });
          if (track.pass?.restart) timeline.restart(frame, id, { paragraphs:before });
          if (fraction < 1) {
            if (timing.textSteps) timing.textSteps = { ...timing.textSteps, fadeRange:[0, amount] };
            else rows.fill(show ? amount : 1-amount, firstRow, limit);
          }
        }
        step.changes[id] = combineEffect(step.changes[id], { paragraphs:[...rows], timing,
          ...(timing.ease !== "cut" ? { [show ? "appear" : "disappear"]: effect } : {})});
      } else {
        if (show && !visibleAtStart.has(id)) (entrance(data,owner).changes[id] ??= {}).show = false;
        if (!show) visibleAtStart.add(id);
        const timing = content.kind === "text" ? textTiming(baseTiming, content.text) : baseTiming;
        const alpha = opacities.get(id) ?? layer.opacity ?? 1;
        if (effect === "fade" && !step.changes[id]) {
          timeline.departures.set(id, { x: layer.x, y: layer.y, show: !show, opacity: alpha });
        }
        if (track.pass?.restart) timeline.restart(frame, id, { show: !show });
        const patch: Change = { show, timing, [show ? "appear" : "disappear"]: effect };
        if (fraction < 1 && timing.textSteps) {
          timing.textSteps = { ...timing.textSteps, fadeRange: [0, amount] };
        } else if (fraction < 1) {
          patch.opacity = alpha * (show ? amount : 1 - amount);
          opacities.set(id, patch.opacity);
          if (!show) {
            delete patch.show;
            delete patch.disappear;
          }
        }
        step.changes[id] = combineEffect(step.changes[id], patch);
      }
    }
  }
  // A final switch can coincide exactly with a path endpoint. Omit only
  // the empty continuation created for that switch, preserving click holds.
  if (merged.size) data.sequences[owner] = data.sequences[owner].filter(({ id }) => {
    if (!merged.has(id) || effects[id] || Object.keys(data.transitions[id].changes).length) return true;
    delete data.transitions[id];
    return false;
  });
  for (const [layer, builds] of inline) applyTextVisibility(data, owner, layer, builds);
  // Content scale belongs to the starting pose. Keep it available while
  // composing growth above, then hand it to the normal keyframe editor.
  for (const layer of page.sheet.items) {
    if (!layer.stretch) continue;
    (entrance(data, owner).changes[layer.id] ??= {}).stretch = layer.stretch;
    delete layer.stretch;
  }
  // A later paragraph entrance must already be hidden on preceding builds.
  for (const id of paragraphs) {
    const initial = data.transitions[owner]?.changes[id]?.paragraphs;
    if (!initial) continue;
    const rows = [...initial];
    for (const frame of data.sequences[owner]) {
      const patch = data.transitions[frame.id].changes[id];
      if (!patch?.paragraphs) continue;
      const next = patch.paragraphs;
      patch.paragraphs = rows.map((v,i) => next[i] === -1 ? v : next[i]);
      if (!patch.timing?.autoReverse) rows.splice(0,rows.length,...patch.paragraphs);
    }
  }
  return effects;
}

// Equal page macros expand to different numbers on successive slides.
// Leave those layers to the staged fade unless the author forced a match.
function pageLabel(item: Layer) {
  return item.content.kind === "text" && item.content.text.includes(pageField);
}

function pairByGeometry(from: Page, to: Page, pairs: Map<string, Layer>, candidates: Set<Layer>, limit: number) {
  const left = from.drawing.labels, right = to.drawing.labels;
  // A later copy can be closer. Reconsider only displaced destinations,
  // keeping one tentative match per source instead of a matrix of distances.
  const matches = new Map<Layer, { item: Layer, distance: number }>();
  const pending = [...to.sheet.items].reverse();
  while (pending.length) {
    const item = pending.pop()!;
    if (pairs.has(item.id) || pageLabel(item) || to.drawing.identities.get(item.id)?.includes(":!!")) continue;
    const b = item.content;
    let best: Layer | undefined, distance = limit;
    for (const source of candidates) {
      const a = source.content;
      if (left.get(source.id) !== right.get(item.id) || a.kind !== b.kind) continue;
      if (a.kind === "image" && b.kind === "image") {
        if (a.src !== b.src) continue;
      } else if (a.kind === "text" && b.kind === "text") {
        if (a.text !== b.text) continue;
      } else if (a.kind === "math" && b.kind === "math") {
        if (a.source !== b.source) continue;
      } else if (source.style?.fill !== item.style?.fill) continue;
      if (a.kind === "path" && b.kind === "path" && (a.tool !== b.tool || a.closed !== b.closed ||
        source.style?.startCap !== item.style?.startCap || source.style?.endCap !== item.style?.endCap)) continue;
      const delta = Math.hypot(source.x-item.x, source.y-item.y, source.width-item.width, source.height-item.height);
      if (delta >= distance || delta >= (matches.get(source)?.distance ?? limit)) continue;
      best = source;
      distance = delta;
      if (!delta) break;
    }
    if (!best) continue;
    if (distance === 0) candidates.delete(best);
    const displaced = matches.get(best);
    if (displaced) pending.push(displaced.item);
    matches.set(best, { item, distance });
  }
  for (const [source, { item }] of matches) {
    candidates.delete(source);
    pairs.set(item.id, source);
  }
}

export function connect(data: Animation, from: Page, to: Page, slideIndex = 1) {
  const key = crypto.randomUUID(), target = to.sheet.id;
  const advance = from.transition;
  // A newer extension may carry a standard fallback in another branch.
  // Retain the primary clock even when using the fallback artwork.
  const incoming = [to.transition, ...(to.alternatives ?? [])].find(entry =>
    child(entry, "morph") || child(entry, "fade") || slideEffects.some(tag => child(entry, tag)));
  const morph = child(incoming, "morph");
  const fade = child(incoming, "fade");
  const cut = child(incoming, "cut");
  const black = (fade ?? cut)?.getAttribute("thruBlk");
  const throughBlack = black === "1" || black === "true";
  // An ordinary cut has no playback interval, even with an Office speed.
  const kind = slideEffects.find(tag => child(incoming, tag));
  // Random carries no Office seed. Freeze a repeatable choice in the deck
  // so a fresh import, scrub and standalone player all use the same effect.
  const choices = ["wheel", "push", "diamond", "circle", "wipe", "blinds", "dissolve"] as const;
  const seed = Math.imul(slideIndex, 0x9e3779b1) >>> 0;
  const variant = kind === "random" && choices[seed % choices.length];
  const node = kind && child(incoming, kind);
  const dir = node?.getAttribute("dir"), orient = node?.getAttribute("orient");
  const spokes = num(node, "spokes");
  (data.slideLinks ??= {})[key] = {from:from.sheet.id,to:target,
    ...(kind && { effect: { kind, ...(variant && { variant }), ...(dir && { dir }), ...(orient && { orient }),
      ...(Number.isInteger(spokes) && spokes > 0 && spokes <= 0xffffffff && { spokes }) } }),
    ...(morph ? { stagedFade: true, effect: { kind: "morph" as const } } : {}),
    ...(throughBlack ? { throughBlack: true } : {}),
    automatic: !!advance?.hasAttribute("advTm"),delay:num(advance,"advTm")/1000};
  const step = entrance(data,key);
  // A missing speed denotes fast, including Morph. New transitions created
  // by the PowerPoint UI may use a different, explicitly stored duration.
  const speed = to.transition?.getAttribute("spd");
  const duration = num(to.transition, "dur", speed === "slow" ? 1000 : speed === "med" ? 750 : 500, timingNamespace) / 1000;
  const span = morph || fade || (kind && (!cut || throughBlack)) ? duration : 0;
  const clock = defaultSlideTiming(morph ? "morph" : fade ? "fade" : kind ?? "cut", span, throughBlack);
  setLinkTiming(step, target, clock, target);
  if (!morph) return;
  // Reserve explicit identities before a nearby lookalike can claim a layer.
  const left = from.drawing.labels, right = to.drawing.labels;
  const candidates = new Set(from.sheet.items);
  const sources = new Map<string, Layer>();
  for (const item of candidates) {
    const identity = from.drawing.identities.get(item.id);
    if (identity) sources.set(identity, item);
  }
  const pairs = new Map<string, Layer>();
  for (const item of to.sheet.items) {
    const identity = to.drawing.identities.get(item.id);
    if (!identity) continue;
    const source = sources.get(identity);
    if (!source) continue;
    if (!identity.includes(":!!") &&
        (pageLabel(source) || pageLabel(item) || left.has(source.id) !== right.has(item.id) ||
         (source.content.kind === "math" && item.content.kind === "math" && source.content.source !== item.content.source))) continue;
    if (candidates.delete(source)) pairs.set(item.id, source);
  }
  // A forced name without a partner should fade, even over a perfect lookalike.
  for (const source of candidates) {
    if (!from.drawing.identities.get(source.id)?.includes(":!!")) continue;
    candidates.delete(source);
    if (source.content.kind === "image") step.changes[source.id] = { unlinked: true };
  }
  // Resolve stationary pairs before new objects can claim a nearby source.
  // PowerPoint often regenerates creation IDs when copying a slide.
  pairByGeometry(from, to, pairs, candidates, .01);
  pairByGeometry(from, to, pairs, candidates, Infinity);
  const option = morph.getAttribute("option");
  for (const item of to.sheet.items) {
    const b = item.content;
    const same = pairs.get(item.id);
    if (!same) {
      if (b.kind === "image" && to.drawing.identities.get(item.id)?.includes(":!!")) step.changes[item.id] = { unlinked: true };
      continue;
    }
    const unit = b.kind !== "text" ? "textbox" : option === "byWord" ? "word" :
      option === "byChar" ? "character" : "textbox";
    step.morphs.push({from:same.id,to:item.id,mode:"move",matching:"content",unit});
  }
}
