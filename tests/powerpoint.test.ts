import { expect, test } from "bun:test";
import { emptyAnimation } from "../src/api/animation";
import { builds, connect, type Page } from "../src/api/import/timing";
import { playbackDuration } from "../src/api/cels/timing";

// Exercise the same DrawingML lookup interface in Bun without a browser DOM.
function node(localName: string, attrs: Record<string,string> = {}, ...children: Element[]): Element {
  return {
    localName, children,
    getAttribute: (key: string) => attrs[key] ?? null,
    hasAttribute: (key: string) => key in attrs,
    getElementsByTagNameNS: (_: string, name: string) => children.flatMap(child => [
      ...(child.localName === name ? [child] : []), ...child.getElementsByTagNameNS("*", name),
    ]),
  } as unknown as Element;
}

function page(id: string, names: string[], transition?: Element) {
  const items = names.map((name, x) => ({ id: name, x, y: 0, content: {kind: "rectangle"} }));
  return {
    sheet: { id, items }, transition,
    drawing: { targets: new Map(items.map(item => [item.id, [item]])), identities: new Map() },
  } as unknown as Page;
}

test("Morph reserves a named target even when a closer shape occurs first", () => {
  const animation = structuredClone(emptyAnimation);
  const from = page("a", ["named", "other"], node("transition", {advTm:"250"}));
  const to = page("b", ["near", "far"], node("transition", {"p14:dur":"700"}, node("morph")));
  from.drawing.identities.set("named", "rectangle:!!keep");
  to.drawing.identities.set("far", "rectangle:!!keep");
  connect(animation, from, to);
  const [key, link] = Object.entries(animation.slideLinks!)[0];
  expect(link).toMatchObject({ automatic: true, delay: .25 });
  const step = animation.transitions[key];
  expect(playbackDuration(step)).toBe(.7);
  expect(step.morphs.map(m => [m.from,m.to])).toEqual([["other","near"], ["named","far"]]);
});

test("simultaneous appearances share one click and the next blink lasts five cycles", () => {
  const animation = structuredClone(emptyAnimation);
  const slide = page("a", ["x", "y"]);
  const appear = { presetClass: "entr", presetID: "1" };
  builds(animation, slide, node("timing", {},
    node("cTn", {...appear, nodeType:"clickEffect"}, node("spTgt", {spid:"x"})),
    node("cTn", {...appear, nodeType:"withEffect"}, node("spTgt", {spid:"y"})),
    node("cTn", {presetClass:"emph", presetID:"35", repeatCount:"5000", nodeType:"clickEffect"},
      node("cBhvr", {}, node("cTn", {dur:"200"}), node("spTgt", {spid:"y"}))),
  ));
  expect(animation.sequences.a).toHaveLength(2);
  const [first, second] = animation.sequences.a.map(f => animation.transitions[f.id]);
  for (const id of ["x","y"]) {
    expect(animation.transitions.a.changes[id].show).toBe(false);
    expect(first.changes[id]).toMatchObject({show:true, appear:"instant"});
  }
  expect(playbackDuration(first)).toBe(0);
  expect(second.changes.y.timing).toEqual({ease:"linear", duration:1, blinks:5});
});

test("exit before re-entry keeps the original visible and uses the full fade duration", () => {
  const animation = structuredClone(emptyAnimation);
  const timing = {nodeType:"clickEffect", presetID:"10"};
  builds(animation, page("s", ["x"]), node("timing", {},
    node("cTn", {...timing, presetClass:"exit"}, node("spTgt", {spid:"x"}),
      node("cBhvr", {}, node("cTn", {dur:"1"})), node("cBhvr", {}, node("cTn", {dur:"500"}))),
    node("cTn", {...timing, presetClass:"entr"}, node("spTgt", {spid:"x"})),
  ));
  expect(animation.transitions.s?.changes.x?.show).not.toBe(false);
  const [first, second] = animation.sequences.s.map(f => animation.transitions[f.id]);
  expect(playbackDuration(first)).toBe(.5);
  expect(first.changes.x.show).toBe(false);
  expect(second.changes.x.show).toBe(true);
});
