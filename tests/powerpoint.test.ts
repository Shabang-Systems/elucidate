import { expect, test } from "bun:test";
import { emptyAnimation } from "../src/api/animation";
import { builds, connect, type Page } from "../src/api/import/timing";
import { linkProgress, linkTiming, playbackDuration, setLinkTiming } from "../src/api/cels/timing";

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
    drawing: { targets: new Map(items.map(item => [item.id, [item]])), identities: new Map(), labels: new Map() },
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

test("Morph keeps the backing with its label when a nearby box is inserted", () => {
  const animation = structuredClone(emptyAnimation);
  const from = page("a", ["old"]);
  const to = page("b", ["empty", "new", "copy"], node("transition", {}, node("morph")));
  from.drawing.labels.set("old", "Heading");
  to.drawing.labels.set("new", "Other");
  to.drawing.labels.set("copy", "Heading");
  from.drawing.identities.set("old", "rectangle:1");
  to.drawing.identities.set("empty", "rectangle:1");
  connect(animation, from, to);
  expect(Object.values(animation.slideLinks!)[0].stagedFade).toBe(true);
  expect(Object.values(animation.transitions)[0].morphs.map(m => m.to)).toEqual(["copy"]);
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

import { placement, type Space } from "../src/api/import/placement";

test("group axes convert slide deltas back into local units, retaining shape insets", () => {
  const space: Space = { x: 80, y: 100, width: 240, height: 120, rotation: 20, axes: [0, 2, -3, 0] };
  const before = { x: 20, y: 80, width: 460, height: 300, rotation: 110, parent: "slide", content: { kind: "rectangle" as const } };
  expect(placement(space, before, before)).toEqual({ x: 80, y: 100, width: 240, height: 120, rotation: 1200000 });
  expect(placement(space, before, { ...before, x: 50, y: 120, rotation: 125 })).toEqual({
    x: 100, y: 90, width: 240, height: 120, rotation: 2100000,
  });
  expect(placement(space, before, { ...before, x: 10, width: 480 })).toMatchObject({ x: 75, y: 100, width: 250 });
});

import { runEnd } from "../src/api/import/write-text";
import { textParts } from "../src/api/text-runs";

test("PowerPoint runs preserve emoji and inline emphasis across source run boundaries", () => {
  const line = "a🙂bcd";
  const edge = runEnd(line, 0, 2);
  expect(line.slice(0, edge)).toBe("a🙂");
  expect(runEnd(line, edge, 20)).toBe(line.length);
  const marks = [{ start: 1, end: 4, fill: "#3E7CB1", size: 40, underline: true }];
  const pieces = [...textParts(marks, 0, edge), ...textParts(marks, edge, line.length)];
  expect(pieces.map(p => line.slice(p.start, p.end))).toEqual(["a", "🙂", "b", "cd"]);
  expect(pieces.filter(p => p.underline).map(p => p.size)).toEqual([40, 40]);
});

test("through-black is retained only for fades that request it", () => {
  for (const thruBlk of ["0", "1", "true", "false"]) {
    const animation = structuredClone(emptyAnimation);
    const transition = node("transition", {spd:"slow"}, node("fade", {thruBlk}));
    connect(animation, page("a", ["x"]), page("b", ["y"], transition));
    const [route] = Object.values(animation.slideLinks!);
    expect(!!route.throughBlack).toBe(thruBlk === "1" || thruBlk === "true");
    expect(playbackDuration(Object.values(animation.transitions)[0])).toBe(1);
  }
});

test("untimed Morph uses half a second and shortening the slide also retimes inherited movement", () => {
  const animation = structuredClone(emptyAnimation);
  connect(animation, page("a", ["x"]), page("b", ["y"], node("transition", {}, node("morph"))));
  const [step] = Object.values(animation.transitions);
  expect(playbackDuration(step)).toBe(.5);
  expect(linkProgress(linkTiming(step, "y"), .5, .5)).toBeCloseTo(.74, 1);
  setLinkTiming(step, "b", { ease: "ease", duration: .25 }, "b");
  expect(playbackDuration(step)).toBe(.25);
  setLinkTiming(step, "y", { ease: "linear", duration: .4 }, "b");
  expect(playbackDuration(step)).toBe(.4);
  setLinkTiming(step, "b", { ease: "cut" }, "b");
  expect(playbackDuration(step)).toBe(.4);
});

import { timingEdits } from "../src/api/import/write-timing";

test("round-trip advance belongs to source, duration to destination and other edits never go missing", () => {
  const original = structuredClone(emptyAnimation);
  connect(original, page("a", ["x"]), page("b", ["y"], node("transition", {}, node("morph"))));
  const addresses = { a: {part: "one", shape: ""}, b: {part: "two", shape: ""} };
  const next = structuredClone(original);
  const [key, link] = Object.entries(next.slideLinks!)[0];
  link.automatic = true;
  link.delay = 1.75;
  setLinkTiming(next.transitions[key], "b", { ...linkTiming(next.transitions[key], "b"), duration: 1.25 }, "b");
  const changes = timingEdits(original, next, addresses)!;
  expect(changes.get("one")?.advance).toEqual(link);
  expect(changes.get("two")?.duration).toBe(1.25);
  expect(changes.get("one")?.duration).toBeUndefined();
  expect(changes.get("two")?.advance).toBeUndefined();
  next.transitions[key].morphs.length = 0;
  expect(timingEdits(original, next, addresses)).toBeUndefined();
});

test("grouped label and shape share one native blink and a keyframe delay", () => {
  const original = structuredClone(emptyAnimation);
  const slide = page("s", ["shape", "label"]);
  slide.drawing.targets.set("group", slide.sheet.items);
  const effects = builds(original, slide, node("timing", {},
    node("cTn", {id:"5", presetClass:"emph", presetID:"35", repeatCount:"5000", nodeType:"clickEffect"},
      node("cBhvr", {}, node("cTn", {dur:"200"}), node("spTgt", {spid:"group"}))),
  ));
  const addresses = { s: {part:"one", shape:"", effects} };
  const next = structuredClone(original);
  const frame = next.sequences.s[0];
  frame.delay = .45;
  const step = next.transitions[frame.id];
  const timing = { ease:"linear", duration:1.2, blinks:4 };
  setLinkTiming(step, "shape", timing, undefined, ["shape", "label"]);
  expect(step.changes.label.timing).toEqual(timing);
  expect(timingEdits(original, next, addresses)?.get("one")?.effects.get("5")).toEqual({delay:.45, timing});
  setLinkTiming(step, "label", { ...timing, duration:2 });
  expect(timingEdits(original, next, addresses)).toBeUndefined();
});

import { slideEdits, writeSlide } from "../src/api/import/write-slide";
import { emptyScene } from "../src/api/scene";

test("moving a slide leaves PowerPoint intact, changing its name or fill patches just that page", () => {
  const slide = { name: "First", x: 0, y: 0, width: 1920, height: 1080, background: "#FFFFFF", children: [] };
  const original = { ...emptyScene, order: ["a"], slides: { a: slide } };
  const addresses = { a: { part: "slide1.xml", shape: "" } };
  const next = structuredClone(original);
  next.slides.a.x = 800;
  expect(slideEdits(original, next, addresses)?.size).toBe(0);
  next.slides.a.name = "A & B";
  next.slides.a.background = "#12345680";
  expect(slideEdits(original, next, addresses)?.get("slide1.xml")).toEqual({ name: "A & B", background: "#12345680" });
  const surface = node("cSld");
  let name: string | undefined;
  surface.setAttribute = (_, value) => { name = value; };
  surface.removeAttribute = () => { name = undefined; };
  const doc = node("sld", {}, surface);
  expect(writeSlide(doc, { name: next.slides.a.name })).toBe(true);
  expect(name).toBe("A & B");
  expect(writeSlide(doc, { name: null })).toBe(true);
  expect(name).toBeUndefined();
  next.slides.a.height = 960;
  expect(slideEdits(original, next, addresses)).toBeUndefined();
});

import { paragraphSources, writeParagraphs } from "../src/api/import/write-paragraphs";
import { writeLine } from "../src/api/import/write-text";

test("inserted and deleted lines keep the original suffix's paragraph metadata", () => {
  const lines = ["Title", "One", "Two", "Three"];
  expect(paragraphSources(lines, ["Title", "One", "", "Two", "Three"])).toEqual([0, 1, -1, 2, 3]);
  expect(paragraphSources(lines, ["Title", "Two", "Three"])).toEqual([0, 2, 3]);
  expect(paragraphSources(lines, ["New", "Title", "One", "Two", "Three"])).toEqual([-1, 0, 1, 2, 3]);
  expect(paragraphSources(["One"], ["First", "Next"])).toEqual([0, -1]);
});

test("native edits preserve fields and carry UTF-16 text across original runs", () => {
  const left = node("t"), right = node("t");
  left.textContent = "ab";
  right.textContent = "cd";
  const paragraph = node("p", {}, node("r", {}, left), node("r", {}, right));
  expect(writeLine(paragraph, "a🙂c", 0)).toBe(true);
  expect(left.textContent).toBe("a🙂");
  expect(right.textContent).toBe("c");
  const field = node("p", {}, node("fld", { type: "slidenum" }));
  expect(writeParagraphs(node("txBody", {}, paragraph, field), "first\nsecond")).toBe(false);
  expect(left.textContent).toBe("a🙂");
});
