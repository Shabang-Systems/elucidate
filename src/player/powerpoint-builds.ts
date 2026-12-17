import type { Animation } from "../api/animation";
import { linkTiming } from "../api/cels/timing";
import { presentationNode as add } from "../api/import/insert-shape";
import { child } from "../api/import/xml";

type Effect = { target: string; show?: boolean; paragraph?: number; blinks?: number; period: number };
export type Build = { delay: number; automatic: boolean; effects: Effect[] };

// Include only intervals that can be faithfully expressed by native visibility
// commands. Geometry changes must still render from the requested playback pose.
export function visibilityBuilds(animation: Animation, owner: string) {
  const builds: Build[] = [];
  const rows = new Map<string, number[]>();
  for (const frame of animation.sequences[owner] ?? []) {
    const step = animation.transitions[frame.id];
    if (!step || step.morphs.length || step.connect.length || step.disconnect.length) return;
    const effects: Effect[] = [];
    for (const [target, change] of Object.entries(step.changes)) {
      if (Object.keys(change).some(key => !["show", "appear", "disappear", "timing", "paragraphs"].includes(key))) return;
      const { show } = change;
      const timing = linkTiming(step, target);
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

function visibility(parent: Element, show: boolean) {
  add(parent, "strVal", { val: show ? "visible" : "hidden" });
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
    for (const [index, effect] of build.effects.entries()) {
      const id = ids.get(effect.target);
      if (!id) throw new Error("missing_animation_target");
      const clock = parallel(effects, next++, build.delay);
      clock.setAttribute("nodeType", index ? "withEffect" : build.automatic ? "afterEffect" : "clickEffect");
      clock.setAttribute("presetClass", effect.blinks ? "emph" : effect.show ? "entr" : "exit");
      clock.setAttribute("presetID", effect.blinks ? "35" : "1");
      clock.setAttribute("presetSubtype", "0");
      const commands = add(clock, "childTnLst");
      const command = effect.blinks ? add(commands, "anim", { calcmode: "discrete", valueType: "str" }) : add(commands, "set");
      const behavior = add(command, "cBhvr");
      const duration = add(behavior, "cTn", { id: next++, dur: effect.period, fill: "hold" });
      const target = add(add(behavior, "tgtEl"), "spTgt", { spid: id });
      if (effect.paragraph !== undefined) {
        text.add(id);
        clock.setAttribute("grpId", "0");
        add(add(target, "txEl"), "pRg", { st: effect.paragraph, end: effect.paragraph });
      }
      add(add(behavior, "attrNameLst"), "attrName").textContent = "style.visibility";
      if (effect.blinks) {
        clock.setAttribute("repeatCount", String(effect.blinks * 1000));
        const values = add(command, "tavLst");
        visibility(add(add(values, "tav", { tm: 0 }), "val"), false);
        visibility(add(add(values, "tav", { tm: 50000 }), "val"), true);
      } else {
        add(add(duration, "stCondLst"), "cond", { delay: 0 });
        visibility(add(command, "to"), !!effect.show);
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
