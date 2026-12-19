import { linkProgress } from "../cels/timing";
import { clockSpeed, effectClocks } from "./powerpoint-motion";
import { emphasisActions, writeHue, writeOpacity } from "./emphasis";
import { emphasisKind } from "../cels/author";
import { legDuration, writeCycles, writePeriod } from "./write-clock";
import { setSlideEffect } from "../cels/slide-effect";
import type { Scene } from "../scene";
import { morphOption, writePageEffect, type PageEffect } from "./write-page-effect";
import { filterRevision, writeFilter, type VisibilityFilter } from "./write-filter";
import type { Animation, Change, SlideLink, Timing } from "../animation";
import type { Addresses } from "./original";
import { equivalent } from "../equivalent";
import { child, first, num, timingNamespace } from "./xml";

type EffectEdit = {
  visibility?: VisibilityFilter;
  automatic?: boolean;
  delay?: number;
  timing?: Timing;
  hue?: number;
  opacity?: number;
};
const transitionFields = ["dir", "orient", "spokes"] as const;
type SlideEdit = {
  morph?: PageEffect["morph"];
  replacement?: PageEffect;
  incoming?: SlideLink["effect"];
  advance?: Pick<SlideLink, "automatic" | "delay">;
  duration?: number;
  effects: Map<string, EffectEdit>;
};

const milliseconds = (seconds: number) => String(Math.round(seconds * 1000));

// Mirror only edits representable by the original timing graph. Any other
// difference must prevent a stale source presentation from being exported.
export function timingEdits(original: Animation | undefined, next: Animation | undefined, addresses: Addresses, last?: string, objects?: Scene["objects"]) {
  const edits = new Map<string, SlideEdit>();
  if (equivalent(original, next)) return edits;
  if (!original || !next) return;
  const projected = structuredClone(original);
  const slide = (id: string) => {
    const part = addresses[id].part;
    const edit = edits.get(part) ?? { effects: new Map<string, EffectEdit>() };
    edits.set(part, edit);
    return edit;
  };
  // Only the final physical slide uses its advance to end the presentation.
  if (last && addresses[last] && !equivalent(projected.endDelays, next.endDelays)) {
    if ([...Object.keys(projected.endDelays ?? {}), ...Object.keys(next.endDelays ?? {})].some(id => id !== last)) return;
    const delay = next.endDelays?.[last];
    if (projected.endDelays?.[last] !== delay)
      slide(last).advance = { automatic: delay !== undefined, delay: delay ?? 0 };
    if (next.endDelays) projected.endDelays = next.endDelays;
    else delete projected.endDelays;
  }
  for (const [id, route] of Object.entries(projected.slideLinks ?? {})) {
    const update = next.slideLinks?.[id];
    if (!update || !addresses[route.from] || !addresses[route.to]) return;
    if (route.automatic !== update.automatic || route.delay !== update.delay) {
      if (!update.automatic && update.delay) return;
      route.automatic = update.automatic;
      route.delay = update.delay;
      slide(route.from).advance = route;
    }
    const step = projected.transitions[id];
    const effect = update.effect;
    const variantChanged = effect?.kind === "random" && !equivalent(route.effect, effect);
    if (step && effect && (variantChanged || route.effect?.kind !== effect.kind || !!route.throughBlack !== !!update.throughBlack)) {
      setSlideEffect(route, step, effect, update.throughBlack);
      const destination = slide(route.to);
      destination.replacement = { effect, black: update.throughBlack,
        morph: effect.kind === "morph" ? morphOption(step.morphs) : undefined };
      destination.duration = step.duration;
    } else if (route.effect && effect && !equivalent(route.effect, effect)) {
      if (route.effect.kind !== effect.kind || route.effect.variant !== effect.variant) return;
      slide(route.to).incoming = route.effect = effect;
    }
    // Office sets one unit for the whole slide. Only patch existing text
    // matches when all of them agree. Other edits still fail the final comparison.
    const pairs = next.transitions[id]?.morphs;
    if (objects && step && pairs && effect?.kind === "morph" && !equivalent(step.morphs, pairs)) {
      const text = pairs.filter(pair => objects[pair.to]?.content.kind === "text");
      const unit = text[0]?.unit;
      if (!["textbox","word","character"].includes(unit) || text.some(pair => pair.unit !== unit)) return;
      for (const [index, pair] of step.morphs.entries()) {
        if (objects[pair.to]?.content.kind !== "text") continue;
        pair.unit = unit;
        if (pairs[index]?.anchors?.length === 0 && !pair.anchors) pair.anchors = [];
      }
      slide(route.to).morph = morphOption(text);
    }
    const current = step?.changes[route.to]?.timing;
    const duration = next.transitions[id]?.changes[route.to]?.timing?.duration;
    if (current && duration && current.duration !== duration && current.ease !== "cut") {
      current.duration = step.duration = duration;
      slide(route.to).duration = duration;
    }
  }
  for (const [owner, frames] of Object.entries(projected.sequences)) {
    for (const [index, frame] of frames.entries()) {
      const update = next.sequences[owner]?.[index];
      const step = projected.transitions[frame.id];
      const target = next.transitions[frame.id];
      if (!update || !step || !target) return;
      const effects = addresses[owner]?.effects?.[frame.id];
      if (!effects?.length) continue;
      const markers = new Set(effects.flatMap(effect => effect.emphasis ? effect.targets : []));
      for (const { node, targets, spin, emphasis } of effects) {
        const patch: EffectEdit = {};
        if (node === effects[0].node && frame.automatic !== update.automatic) patch.automatic = update.automatic;
        // Multiple XML effects may share a single object clock. Compare each
        // one against the untouched source, even after projecting its sibling.
        const source: Change | undefined = original.transitions[frame.id]?.changes[targets[0]];
        // Older source indexes did not identify marker commands. Never
        // rewrite a separate interval using the motion command's timing.
        if (source?.emphasisTiming && !markers.has(targets[0]) &&
            (!equivalent(source, target.changes[targets[0]]) || update.delay !== frame.delay)) return;
        const field = spin && source?.rotationTiming ? "rotationTiming"
          : emphasis && source?.emphasisTiming ? "emphasisTiming" : "timing";
        const timing = target.changes[targets[0]]?.[field];
        const delay = update.delay + (timing?.offset ?? 0);
        if (delay !== frame.delay + (source?.[field]?.offset ?? 0)) patch.delay = delay;
        if (source?.[field] && timing && source[field].offset !== timing.offset) {
          for (const key of targets) {
            const change = step.changes[key];
            if (!change?.[field] || target.changes[key]?.[field]?.offset !== timing.offset) return;
            change[field] = { ...change[field], offset: timing.offset };
            if (timing.offset === undefined) delete change[field].offset;
          }
        }
        const revision = !spin && !emphasis && filterRevision(step.changes[targets[0]], target.changes[targets[0]]);
        if (revision) {
          for (const key of targets) {
            if (!equivalent(revision, filterRevision(step.changes[key], target.changes[key]))) return;
            Object.assign(step.changes[key], revision.fields);
          }
          patch.visibility = revision.visibility;
        }
        const prior = source?.[field];
        const marker = emphasisKind(prior);
        if (timing?.duration && prior && (marker || source.stretch || source.motion || prior.spin || prior.rgb) &&
            !equivalent({ ...timing, offset: undefined }, { ...prior, offset: undefined })) {
          if (timing.ease !== "linear" && timing.ease !== "smooth") return;
          if (timing.curve || marker !== emphasisKind(timing) || prior.spin !== timing.spin || prior.rgb !== timing.rgb) return;
          if (marker === "blinks" && !Number.isInteger(timing.blinks)) return;
          if (timing.hue !== prior.hue) patch.hue = timing.hue;
          if (timing.temporaryOpacity !== prior.temporaryOpacity) patch.opacity = timing.temporaryOpacity;
          // A different resting pose can change later relative transforms.
          if (linkProgress(timing, 1, 1) !== linkProgress(prior, 1, 1) && frames.slice(index+1).some(
            later => targets.some(key => projected.transitions[later.id]?.changes[key]))) return;
          for (const key of targets) {
            if (!step.changes[key]?.[field] || !equivalent(target.changes[key]?.[field], timing)) return;
            step.changes[key][field] = timing;
          }
          patch.timing = timing;
        }
        if (Object.keys(patch).length) slide(owner).effects.set(node, patch);
      }
      frame.delay = update.delay;
      frame.automatic = update.automatic;
    }
  }
  return equivalent(projected, next) ? edits : undefined;
}

function startCondition(clock: Element) {
  const starts = child(clock, "stCondLst");
  const condition = child(starts, "cond");
  if (starts?.children.length !== 1 || condition?.hasAttribute("evt") || condition?.children.length) return;
  return condition;
}

function timingClocks(root: Element) {
  return Array.from(root.getElementsByTagNameNS("*", "cTn"));
}

export function writeTiming(root: Element, edit: SlideEdit) {
  if (edit.replacement && !writePageEffect(root, edit.replacement)) return false;
  const transitions = Array.from(root.getElementsByTagNameNS("*", "transition"));
  if (edit.morph) {
    const matches = transitions.map(entry => child(entry,"morph")).filter(entry => entry !== undefined);
    if (!matches.length) return false;
    for (const morph of matches) morph.setAttribute("option", edit.morph);
  }
  if (!transitions.length && edit.advance) {
    const transition = root.ownerDocument.createElementNS(root.namespaceURI, "p:transition");
    root.insertBefore(transition, child(root, "timing") ?? child(root, "extLst") ?? null);
    transitions.push(transition);
  }
  // Advance is stored on the outgoing slide, duration on the incoming one.
  // Keep both branches of AlternateContent in sync for older Office readers.
  for (const entry of transitions) {
    if (edit.incoming) {
      const effect = child(entry, edit.incoming.kind);
      if (!effect) return false;
      for (const key of transitionFields) {
        const value = edit.incoming[key];
        if (value === undefined) effect.removeAttribute(key);
        else effect.setAttribute(key, String(value));
      }
    }
    if (edit.advance) {
      entry.setAttribute("advClick", edit.advance.automatic ? "0" : "1");
      if (edit.advance.automatic) entry.setAttribute("advTm", milliseconds(edit.advance.delay));
      else entry.removeAttribute("advTm");
    }
    if (edit.duration) {
      entry.setAttribute("spd", edit.duration < .65 ? "fast" : edit.duration < .9 ? "med" : "slow");
      if (entry.parentElement?.localName !== "Fallback") {
        entry.setAttributeNS(timingNamespace, "p14:dur", milliseconds(edit.duration));
      }
    }
  }
  if ((edit.duration || edit.incoming) && !transitions.length) return false;
  if (!edit.effects.size) return true;
  const nodes = new Map(timingClocks(root).map(n => [n.getAttribute("id"), n]));
  // The main sequence waits on the outer parallel group. The first
  // effect describes its trigger. Siblings keep their relative delays.
  const triggers = new Map<Element, Element>();
  if (Array.from(edit.effects.values()).some(e => e.automatic !== undefined)) {
    const main = Array.from(nodes.values()).find(n => n.getAttribute("nodeType") === "mainSeq");
    for (const group of Array.from(child(main, "childTnLst")?.children ?? [])) {
      const gate = child(group, "cTn");
      if (!gate || group.localName !== "par") continue;
      const condition = startCondition(gate);
      const leaders = timingClocks(gate).filter(n => ["clickEffect", "afterEffect"].includes(n.getAttribute("nodeType") ?? ""));
      if (leaders.length === 1 && condition &&
          ["indefinite", "0"].includes(condition.getAttribute("delay") ?? "")) triggers.set(leaders[0], condition);
    }
  }
  let next = 1;
  for (const id of nodes.keys()) next = Math.max(next, Number(id) + 1);
  for (const [key, { automatic, delay, timing, visibility, hue, opacity }] of edit.effects) {
    const node = nodes.get(key);
    if (!node) return false;
    if (automatic !== undefined) {
      const condition = triggers.get(node);
      if (!condition) return false;
      condition.setAttribute("delay", automatic ? "0" : "indefinite");
      node.setAttribute("nodeType", automatic ? "afterEffect" : "clickEffect");
    }
    const clocks = effectClocks(node);
    // A shared delay would add to the existing stagger on each command.
    if ((delay !== undefined || timing) && !clocks.length && emphasisActions(node).length > 1) return false;
    const condition = startCondition(node);
    const local = clocks.map(startCondition);
    const rate = clockSpeed(node);
    const wait = num(local[0], "delay") / rate;
    const retimed = !!(timing || visibility);
    if (condition && (delay !== undefined || (wait && retimed))) {
      for (const start of local) start?.setAttribute("delay", "0");
      condition.setAttribute("delay", delay === undefined ? String(Math.round(num(condition, "delay") + wait)) : milliseconds(delay));
    } else if (delay !== undefined || (wait && retimed && rate !== 1)) {
      if (!local.length || local.some(c => !c)) return false;
      const localDelay = delay === undefined ? Math.round(wait) : Math.round(delay * 1000 * (retimed ? 1 : rate));
      for (const start of local) start?.setAttribute("delay", String(localDelay));
    }
    // The edited period already includes speed, cycles and ramp.
    if (retimed) {
      node.removeAttribute("spd");
      node.removeAttribute("repeatDur");
      for (const clock of clocks) {
        for (const attr of ["repeatCount", "repeatDur", "autoRev", "accel", "decel", "spd"]) clock.removeAttribute(attr);
      }
    }
    if (visibility) {
      if (!writeFilter(node, visibility, next++)) return false;
      writeCycles(node, visibility);
    }
    if (!timing) continue;
    const preset = node.getAttribute("presetClass") === "emph" ? node.getAttribute("presetID") : null;
    if (preset === "35" && timing.blinks && timing.duration) {
      const period = Math.round(1000 * timing.duration / timing.blinks);
      if (!writePeriod(node, period)) return false;
      node.setAttribute("repeatCount", String(timing.blinks * 1000));
      continue;
    }
    const paint = timing.rgb || timing.hue !== undefined;
    const opacityEffect = preset === "9" && timing.temporaryOpacity !== undefined;
    const transform = ["animMotion", "animRot", "animScale"].some(tag => first(node, tag));
    if (!transform && !opacityEffect && !(paint && first(node, "animClr"))) return false;
    if (!writePeriod(node, legDuration(timing), !transform)) return false;
    if (!transform && hue !== undefined && !writeHue(node, hue)) return false;
    if (opacityEffect && opacity !== undefined && !writeOpacity(node, opacity)) return false;
    writeCycles(node, timing);
    const [a,b] = timing.ease === "smooth" ? timing.ramp ?? [.5,.5] : [0,0];
    node.setAttribute("accel", String(Math.round(a * 100000)));
    node.setAttribute("decel", String(Math.round(b * 100000)));
  }
  return true;
}
