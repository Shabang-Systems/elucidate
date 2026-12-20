import { scheduleTrigger } from "../src/api/import/build-schedule";
import { writeOpacity } from "../src/api/import/emphasis";
import { imageColorMatrix } from "../src/api/media/image-color";
import { applyTextVisibility } from "../src/api/import/text-visibility";
import { shadowGeometry } from "../src/api/shadow";
import { pictureStrip, stripCells } from "../src/api/import/diagram-strip";
import { diagramCycle, diagramRoots } from "../src/api/import/diagram-layout";
import { diagramTree, hierarchyDiagram } from "../src/api/import/diagram";
import { labelBounds, svgText, readSvgRuns } from "../src/api/import/svg-text";
import { applySvgOpacity } from "../src/api/import/svg-paint";
import { revealRuns, stepProgress, steppedRuns, textOffsets } from "../src/api/cels/text-steps";
import { applyPaint, defaults as svgDefaults, svgViewport } from "../src/api/import/svg-style";
import { svgPaths } from "../src/api/import/svg";
import { svgWindow } from "../src/api/import/svg-geometry";
import type { Artwork } from "../src/api/media/pdf";
import { groupCenters } from "../src/api/cels/group-motion";
import { readFontParts } from "../src/api/import/font-parts";
import { expandPageField, pageField } from "../src/api/page-number";
import { setAppearance } from "../src/api/cels/author";
import { Parts, relationship } from "../src/api/import/xml";
import { JSZip } from "../vendor/export/pptxgen.mjs";
import { placeholderChain } from "../src/api/import/placeholder";
import { zoomEffects, zoomPose } from "../src/api/cels/zoom";
import { artworkStamp, artworkInk, inkInsets } from "../src/api/media/math-artwork";
import { labelBoundary } from "../src/api/import/math-label";
import { expect, spyOn, test } from "bun:test";
import * as tracking from "../src/api/import/tracking";
import * as textMetrics from "../src/components/text-metrics";
import { typeLayer } from "../src/api/import/text";
import { emptyAnimation, slideEffects } from "../src/api/animation";
import { builds, connect, type Page } from "../src/api/import/timing";
import { fadePose } from "../src/api/cels/fade";
import { eased, linkProgress, linkTiming, playbackDuration, setLinkTiming } from "../src/api/cels/timing";

// Exercise the same DrawingML lookup interface in Bun without a browser DOM.
function node(localName: string, attrs: Record<string,string> = {}, ...children: Element[]): Element {
  return {
    localName, children,
    get attributes() { return Object.entries(attrs).map(([name, value]) => ({name, value})); },
    get firstElementChild() { return children[0] ?? null; },
    getAttributeNS: (ns: string, key: string) => {
      const prefix = ns.endsWith("/relationships") ? "r" : ns.endsWith("/2010/main") ? "p14" : "m";
      return attrs[prefix+":"+key] ?? null;
    },
    getAttribute: (key: string) => attrs[key] ?? null,
    setAttribute: (key: string, value: string) => { attrs[key] = value; },
    removeAttribute: (key: string) => { delete attrs[key]; },
    setAttributeNS: (_: string, key: string, value: string) => { attrs[key] = value; },
    append: (element: Element) => children.push(element),
    cloneNode(this: Element, deep: boolean) {
      const copy = node(localName, {...attrs}, ...(deep ? children.map(c => c.cloneNode(true) as Element) : []));
      if (deep && !children.length) copy.textContent = this.textContent;
      return copy;
    },
    removeChild: (element: Element) => children.splice(children.indexOf(element), 1)[0],
    insertBefore: (element: Element, before: Element | null) => {
      if (children.includes(element)) children.splice(children.indexOf(element), 1);
      children.splice(before ? children.indexOf(before) : children.length, 0, element);
    },
    ownerDocument: { createElementNS: (namespaceURI: string, tag: string) => Object.assign(node(tag.split(":").pop()!), { namespaceURI }) },
    hasAttribute: (key: string) => key in attrs,
    getElementsByTagNameNS: (_: string, name: string) => children.flatMap(child => [
      ...(child.localName === name ? [child] : []), ...child.getElementsByTagNameNS("*", name),
    ]),
  } as unknown as Element;
}

function page(id: string, names: string[], transition?: Element) {
  const items = names.map((name, x) => ({ id: name, x, y: 0, width: 100, height: 40, content: {kind: "rectangle"} }));
  return {
    sheet: { id, items }, transition,
    drawing: { textPositions: new Map(), targetAngles: new Map(), targets: new Map(items.map(item => [item.id, [item]])), identities: new Map(), labels: new Map() },
  } as unknown as Page;
}

test("PowerPoint resolves duplicate placeholder roles by layout index and inherits the master role", () => {
  const label = node("sp", {}, node("ph", {idx:"7"}));
  const first = node("sp", {}, node("ph", {type:"body",idx:"2"}));
  const second = node("sp", {}, node("ph", {type:"body",idx:"7"}));
  const body = node("sp", {}, node("ph", {type:"body",idx:"1"}));
  const style = node("bodyStyle");
  const master = node("sldMaster", {}, body, style);
  const layout = node("sldLayout", {}, first, second);
  expect(placeholderChain(label,layout,master)).toEqual([label,second,body,style]);
  const explicit = node("sp", {}, node("ph", {type:"body",idx:"7"}));
  expect(placeholderChain(explicit,layout,master)).toEqual([explicit,second,body,style]);
});

test("subtitles inherit body text, centered titles inherit title text and slide numbers keep their own style", () => {
  const layout = node("sldLayout");
  const master = node("sldMaster", {}, node("titleStyle"), node("bodyStyle"), node("otherStyle"));
  for (const [type,style] of [["subTitle","bodyStyle"],["ctrTitle","titleStyle"],["sldNum","otherStyle"]]) {
    const shape = node("sp", {}, node("ph", {type}));
    expect(placeholderChain(shape,layout,master).map(n => n.localName)).toEqual(["sp",style]);
    expect(placeholderChain(shape,layout,node("sldMaster"))).toEqual([shape]);
  }
});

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

test("Morph stages page fields separately unless explicitly linked", () => {
  for (const name of [undefined, "text:Slide Number", ":!!footer"]) {
    const data = structuredClone(emptyAnimation);
    const from = page("a", ["old", "title"]), to = page("b", ["new", "copy"], node("transition", {}, node("morph")));
    for (const slide of [from, to]) {
      const [field, title] = slide.sheet.items;
      field.content = {kind:"text", text:pageField};
      title.content = {kind:"text", text:"Chapter"};
      if (name) slide.drawing.identities.set(field.id, name);
    }
    connect(data, from, to);
    const targets = Object.values(data.transitions)[0].morphs.map(pair => pair.to);
    expect(targets).toEqual(name === ":!!footer" ? ["new", "copy"] : ["copy"]);
  }
});

test("unmatched forced Morph names never fall back to identical geometry on either side", () => {
  for (const [source, target] of [["!!old", "!!new"], ["!!old", "new"], ["old", "!!new"]]) {
    const data = structuredClone(emptyAnimation);
    const from = page("a", ["old"]);
    const to = page("b", ["new"], node("transition", {}, node("morph")));
    from.drawing.identities.set("old", ":" + source);
    to.drawing.identities.set("new", ":" + target);
    connect(data, from, to);
    expect(Object.values(data.transitions)[0].morphs).toEqual([]);
  }
});

test("Morph reserves stationary objects before pairing new objects in drawing order", () => {
  const data = structuredClone(emptyAnimation);
  const from = page("a", ["stationary", "moving"]);
  const to = page("b", ["new", "same"], node("transition", {}, node("morph")));
  to.sheet.items[0].x = .1;
  to.sheet.items[1].x = 0;
  connect(data, from, to);
  expect(Object.values(data.transitions)[0].morphs.map(m => [m.from, m.to])).toEqual([
    ["moving", "new"], ["stationary", "same"],
  ]);
});

test("Morph gives a moving original to its nearest copy and rematches the displaced copy", () => {
  for (const order of [["far", "near"], ["near", "far"]]) {
    const data = structuredClone(emptyAnimation);
    const from = page("a", ["first", "second"]);
    const to = page("b", order, node("transition", {}, node("morph")));
    from.sheet.items[0].x = 0;
    from.sheet.items[1].x = 100;
    for (const item of to.sheet.items) item.x = item.id === "near" ? 5 : 40;
    connect(data, from, to);
    const pairs = Object.values(data.transitions)[0].morphs;
    expect(Object.fromEntries(pairs.map(m => [m.to, m.from]))).toEqual({near:"first", far:"second"});
  }
});

test("an incoming plain connector cannot consume an unrelated arrow", () => {
  const data = structuredClone(emptyAnimation);
  const from = page("a", ["arrow"]);
  const to = page("b", ["connector"], node("transition", {}, node("morph")));
  for (const layer of [...from.sheet.items, ...to.sheet.items]) {
    layer.content = {kind:"path", tool:"line", closed:false, nodes:[{x:0,y:0},{x:1,y:1}]};
    layer.style = {fill:"#00000000", stroke:"#000000", strokeWidth:4, endCap:layer.id === "arrow" ? "arrow" : "flat"};
  }
  connect(data, from, to);
  expect(Object.values(data.transitions)[0].morphs).toEqual([]);
});

test("unrelated equations dissolve while explicitly paired equations retain their link", () => {
  for (const named of [undefined, "math:shared", ":!!expression"]) {
    const data = structuredClone(emptyAnimation);
    const from = page("a", ["old"]);
    const to = page("b", ["new"], node("transition", {}, node("morph")));
    from.sheet.items[0].content = {kind:"math", source:"x"};
    to.sheet.items[0].content = {kind:"math", source:"y"};
    if (named) {
      from.drawing.identities.set("old", named);
      to.drawing.identities.set("new", named);
    }
    connect(data, from, to);
    expect(Object.values(data.transitions)[0].morphs).toHaveLength(named === ":!!expression" ? 1 : 0);
  }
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

test("a reversing blink doubles the duration without counting repeats twice", () => {
  const animation = structuredClone(emptyAnimation);
  builds(animation, page("a", ["x"]), node("timing", {},
    node("cTn", {presetClass:"emph", presetID:"35", repeatCount:"2000", autoRev:"1", nodeType:"clickEffect"},
      node("cBhvr", {}, node("cTn", {dur:"100"}), node("spTgt", {spid:"x"}))),
  ));
  const step = animation.transitions[animation.sequences.a[0].id];
  expect(step.changes.x.timing).toEqual({ease:"linear", blinks:2, duration:.4, autoReverse:true});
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

import { picturePlacement, placement, rotatedOffset, type Space } from "../src/api/import/placement";

test("rotating an inset label with its shape keeps their shared native pivot", () => {
  const labelOffset = { x: 20, y: 10 };
  const space: Space = { x: 100, y: 200, width: 200, height: 120, rotation: 0, axes: [1,0,0,1], labelOffset };
  const before = { x: 140, y: 220, width: 160, height: 100, parent: "s", content: {kind: "text" as const, text: "Example"} };
  const offset = rotatedOffset(labelOffset, 90);
  expect(offset.x).toBeCloseTo(-10);
  expect(offset.y).toBeCloseTo(20);
  const turned = { ...before, x: 110, y: 230, rotation: 90 };
  expect(placement(space, before, turned)).toEqual({ x: 100, y: 200, width: 200, height: 120, rotation: 5400000 });
  // A turn about the label alone must instead move the containing shape.
  expect(placement(space, before, { ...before, rotation: 90 })).toMatchObject({ x: 130, y: 190 });
});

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

test("plain cuts ignore Office duration hints", () => {
  const animation = structuredClone(emptyAnimation);
  connect(animation, page("a", []), page("b", [], node("transition", {spd:"slow"}, node("cut", {thruBlk:"0"}))));
  expect(playbackDuration(Object.values(animation.transitions)[0])).toBe(0);
  const root = node("sld");
  const { pages } = presentationTimings({ ...emptyScene, order: ["a","b"], animation }, false);
  expect(writeTransition(root, pages.get(2)!)).toBe(true);
  expect(root.getElementsByTagNameNS("*","cut")).toHaveLength(2);
});

test("extensions prefer a supported transition and retain primary timing with a fallback", () => {
  for (const name of ["flash", "unsupported"]) {
    const animation = structuredClone(emptyAnimation);
    const target = page("b", [], node("transition", { "p14:dur": "1230" }, node(name)));
    target.alternatives = [node("transition", {}, node("fade", { thruBlk: "1" }))];
    connect(animation, page("a", []), target);
    const [route] = Object.values(animation.slideLinks!);
    expect(route.effect?.kind).toBe(name === "flash" ? "flash" : undefined);
    expect(!!route.throughBlack).toBe(name !== "flash");
    const [step] = Object.values(animation.transitions);
    expect(linkTiming(step, "b")).toMatchObject({ duration: 1.23, ease: "linear" });
  }
});

test("ordinary slide fades retain their cosine opacity across the editable clock", () => {
  const animation = structuredClone(emptyAnimation);
  connect(animation, page("a", []), page("b", [], node("transition", {"p14:dur":"1500"}, node("fade"))));
  const [step] = Object.values(animation.transitions);
  for (const id of ["b", "inherited"]) {
    const clock = linkTiming(step, id);
    expect(clock.duration).toBe(1.5);
    for (let frame = 0; frame <= 150; frame++) {
      const t = frame / 150;
      expect(Math.abs(linkProgress(clock, t, 1.5) - Math.sin(Math.PI * t / 2) ** 2)).toBeLessThan(.00022);
    }
  }
});

test("through-black is retained only for fades that request it", () => {
  for (const thruBlk of ["0", "1", "true", "false"]) {
    const animation = structuredClone(emptyAnimation);
    const transition = node("transition", {spd:"slow"}, node("fade", {thruBlk}));
    connect(animation, page("a", ["x"]), page("b", ["y"], transition));
    const [route] = Object.values(animation.slideLinks!);
    expect(!!route.throughBlack).toBe(thruBlk === "1" || thruBlk === "true");
    const [step] = Object.values(animation.transitions);
    expect(playbackDuration(step)).toBe(1);
    expect(linkTiming(step, "b").ease).toBe(route.throughBlack ? "linear" : "bezier");
  }
});

test("untimed Morph uses half a second and shortening the slide also retimes inherited movement", () => {
  const animation = structuredClone(emptyAnimation);
  connect(animation, page("a", ["x"]), page("b", ["y"], node("transition", {}, node("morph"))));
  const [step] = Object.values(animation.transitions);
  expect(Object.values(animation.slideLinks!)[0].effect?.kind).toBe("morph");
  expect(linkTiming(step, "b").ease).toBe("glide");
  expect(playbackDuration(step)).toBe(.5);
  // Distances in pixels from a 1600 px PowerPoint Morph at 33 ms intervals.
  for (const id of ["b", "y"]) {
    const timing = linkTiming(step, id);
    for (const [ms, distance] of [[33, 59.83], [66, 205.22], [165, 790.57], [330, 1440.02], [462, 1593.89]]) {
      expect(Math.abs(1600 * linkProgress(timing, ms / 500, .5) - distance)).toBeLessThan(.15);
    }
    // Independent two-second recording of the same move.
    const slow = { ...timing, duration: 2 };
    for (const [ms, distance] of [[99, 34.91], [330, 296.34], [462, 494.6], [1485, 1515.27]]) {
      expect(Math.abs(1600 * linkProgress(slow, ms / 2000, 2) - distance)).toBeLessThan(.15);
    }
    let previous = linkProgress(slow, 0, 2);
    expect(previous).toBe(0);
    for (let i = 1; i <= 1000; i++) {
      const progress = linkProgress(slow, i / 1000, 2);
      expect(progress).toBeGreaterThan(previous);
      previous = progress;
    }
    expect(previous).toBe(1);
  }
  setLinkTiming(step, "b", { ease: "ease", duration: .25 }, "b");
  expect(playbackDuration(step)).toBe(.25);
  setLinkTiming(step, "y", { ease: "linear", duration: .4 }, "b");
  expect(playbackDuration(step)).toBe(.4);
  setLinkTiming(step, "b", { ease: "cut" }, "b");
  expect(playbackDuration(step)).toBe(.4);
});

import { timingEdits, writeTiming } from "../src/api/import/write-timing";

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

test("editing the shared Morph unit preserves fallback transitions and non-text pairs", () => {
  const original = structuredClone(emptyAnimation);
  const from = page("a", ["x","y","z"]), to = page("b", ["u","v","w"], node("transition", {}, node("morph")));
  for (const slide of [from,to]) {
    for (const item of slide.sheet.items.slice(0,2)) item.content = {kind:"text",text:"one two"};
  }
  connect(original, from, to);
  const addresses = {a:{part:"one",shape:""}, b:{part:"two",shape:""}};
  const objects = Object.fromEntries(to.sheet.items.map(item => [item.id,item]));
  const morph = node("morph", {option:"byObject"});
  const fallback = node("transition", {}, node("fade"));
  const root = node("sld", {}, node("transition", {}, morph), fallback);
  for (const [unit,option] of [["word","byWord"],["character","byChar"],["textbox","byObject"]] as const) {
    const next = structuredClone(original);
    const pairs = Object.values(next.transitions)[0].morphs;
    expect(pairs).toHaveLength(3);
    for (const pair of pairs.slice(0,2)) Object.assign(pair, {unit,anchors:[]});
    const edits = timingEdits(original,next,addresses,"b",objects)!;
    expect(writeTiming(root,edits.get("two")!)).toBe(true);
    expect(morph.getAttribute("option")).toBe(option);
    expect(fallback.firstElementChild?.localName).toBe("fade");
    expect(writeTiming(node("sld",{},fallback),edits.get("two")!)).toBe(false);
    pairs[0].matching = "manual";
    expect(timingEdits(original,next,addresses,"b",objects)).toBeUndefined();
    pairs[0].matching = "content";
    pairs[0].unit = unit === "word" ? "character" : "word";
    expect(timingEdits(original,next,addresses,"b",objects)).toBeUndefined();
  }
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

import { readNotes } from "../src/api/import/notes";
import { slideEdits, writeSlide } from "../src/api/import/write-slide";
import { emptyScene } from "../src/api/scene";

test("speaker notes keep runs and breaks while excluding slide numbers and footers", () => {
  const text = (value: string) => node("r", {}, Object.assign(node("t"), { textContent: value }));
  const shape = (type: string, ...lines: Element[]) => node("sp", {}, node("ph", {type}), node("txBody", {}, ...lines));
  const page = node("notes", {}, shape("sldNum", node("p", {}, text("4"))),
    shape("body", node("p", {}, text("Wait "), text("& listen"), node("br"), text("again")),
      node("p"), node("p", {}, text("Next"))), shape("ftr", node("p", {}, text("Footer"))));
  expect(readNotes(page)).toBe("Wait & listen\nagain\n\nNext");
  expect(readNotes(node("notes", {}, shape("body", node("p"))))).toBeUndefined();
});

test("adding or clearing notes produces only a notes patch", () => {
  const slide = { name: null, x: 0, y: 0, width: 1920, height: 1080, children: [] };
  const blank = { ...emptyScene, order: ["a"], slides: { a: slide } };
  const annotated = { ...blank, slides: { a: { ...slide, notes: "Pause" } } };
  const addresses = { a: { part: "slide1.xml", shape: "" } };
  expect(slideEdits(blank, annotated, addresses)?.get("slide1.xml")).toEqual({ notes: "Pause" });
  expect(slideEdits(annotated, blank, addresses)?.get("slide1.xml")).toEqual({ notes: "" });
});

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

import { textPositions } from "../src/api/import/paragraphs";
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

import { shapePlan } from "../src/api/import/insert-shape";
import { defaultCircle, defaultPath, defaultType } from "../src/api/style";
import type { Scene } from "../src/api/scene";

test("new native shapes retain direction, scale and alpha", () => {
  const box = { x: 12, y: 34, width: 200, height: 100, parent: "slide" };
  const arrow = shapePlan({ ...box, style: { ...defaultPath, endCap: "arrow" },
    content: { kind: "path", tool: "line", closed: false, nodes: [{ x: 1, y: .5 }, { x: 0, y: .5 }] } }, .01);
  expect(arrow).toMatchObject({ preset: "line", flipH: true, flipV: false,
    change: { box: { x: 1200, y: 8400, width: 20000, height: 0 }, weight: 500 } });
  const rectangle = shapePlan({ ...box, opacity: .5, style: { ...defaultCircle, radius: 20, fill: "#12345680" },
    content: { kind: "rectangle" } }, .01);
  expect(rectangle).toMatchObject({ preset: "roundRect", radius: .2, change: { fill: "#12345640" } });
});

test("editing shared artwork detaches just the affected page behind its native shapes", () => {
  const item = { x:0, y:0, width:20, height:20, parent:"s", content:{kind:"circle" as const} };
  const slide = { ...item, name:null, children:["logo","stripe","title"] };
  const original: Scene = { ...emptyScene, order:["s"], slides:{s:slide}, objectOrder:slide.children,
    objects:{logo:item, stripe:{...item,x:20}, title:{...item,x:40}} };
  const part = "slide.xml", inherited = { part, shape:"", inherited:true };
  const addresses = {s:{part,shape:""}, logo:inherited, stripe:inherited, title:{part,shape:"3"}};
  const next = structuredClone(original);
  next.objects.title.x = 60;
  expect(slideEdits(original, next, addresses)?.size).toBe(0);
  next.objects.logo.x = 10;
  const patch = slideEdits(original, next, addresses)?.get(part);
  expect(patch?.detachArtwork).toBe(true);
  expect(patch?.insertions?.map(({item,before}) => [item.x,before])).toEqual([[10,"3"],[20,"3"]]);
  const doc = node("sld", {}, node("cSld"));
  expect(writeSlide(doc, {detachArtwork:true})).toBe(true);
  expect(doc.getAttribute("showMasterSp")).toBe("0");
});

test("new artwork is inserted in slide order without renumbering the old animation targets", () => {
  const item = { x: 0, y: 0, width: 100, height: 100, parent: "a", content: { kind: "circle" as const } };
  const slide = { ...item, name: null, children: ["old"] };
  const original: Scene = { ...emptyScene, order: ["a"], slides: { a: slide }, objectOrder: ["old"], objects: { old: item } };
  const next = structuredClone(original);
  next.slides.a.children = next.objectOrder = ["behind", "old", "front"];
  next.objects.behind = next.objects.front = item;
  const source = { a: { part: "slide.xml", shape: "" }, old: { part: "slide.xml", shape: "42" } };
  const patch = slideEdits(original, next, source)?.get("slide.xml");
  expect(patch?.insertions?.map(layer => layer.before)).toEqual(["42", undefined]);
  next.objects.behind = { ...item, parent: null };
  expect(slideEdits(original, next, source)).toBeUndefined();
});

import { readCurve, writeCurve } from "../src/api/import/curve";

test("custom PowerPoint geometry keeps asymmetric tangents and a curved closing edge", () => {
  const pt = (x: number, y: number) => node("pt", { x: String(x), y: String(y) });
  const path = node("path", { w: "100", h: "100" },
    node("moveTo", {}, pt(50, 0)),
    node("cubicBezTo", {}, pt(75, 25), pt(100, 50), pt(100, 100)),
    node("lnTo", {}, pt(0, 100)),
    node("cubicBezTo", {}, pt(0, 25), pt(25, 50), pt(50, 0)),
    node("close"));
  const curve = readCurve(path)!;
  expect(curve.closed).toBe(true);
  expect(curve.nodes).toHaveLength(3);
  expect(curve.nodes[0]).toEqual({x:.5,y:0,handle:{x:.25,y:.25},incoming:{x:-.25,y:.5}});
  expect(curve.nodes[2].straight).toBe(true);
  expect(readCurve(path, true)!.nodes[0].incoming).toEqual({ x:.25, y:.5 });
});

test("quadratics convert to cubic tangents without changing the curve", () => {
  const path = node("path", {w:"10", h:"10"}, node("moveTo", {}, node("pt", {x:"0",y:"0"})),
    node("quadBezTo", {}, node("pt", {x:"5",y:"10"}), node("pt", {x:"10",y:"0"})));
  const curve = readCurve(path)!;
  expect(curve.nodes[0].handle).toEqual({ x: 1/3, y: 2/3 });
  expect(curve.nodes[1].incoming).toEqual({ x: -1/3, y: 2/3 });
  expect(readCurve(node("path", {w:"10",h:"10"}, node("arcTo")))).toBeUndefined();
});

import { writeBuilds, nativeBuilds } from "../src/player/powerpoint-builds";

test("an empty background keeps its click and the following simultaneous entrance", () => {
  const slide = page("s", ["label","other"]);
  slide.sheet.items[0].content = {kind:"text",text:"No backing"};
  const click = {presetClass:"entr",presetID:"1",nodeType:"clickEffect"};
  const data = structuredClone(emptyAnimation);
  const root = node("timing", {},
    node("cTn", {...click,id:"1"}, node("spTgt",{spid:"label"})),
    node("cTn", {...click,id:"2"}, node("spTgt",{spid:"label"},node("bg"))),
    node("cTn", {...click,id:"3",nodeType:"withEffect"},
      node("stCondLst",{},node("cond",{delay:"300"})),node("spTgt",{spid:"other"})));
  const effects = builds(data,slide,root);
  expect(data.sequences.s).toHaveLength(2);
  const [first,second] = data.sequences.s;
  expect(data.transitions[first.id].changes.other).toBeUndefined();
  expect(data.transitions[second.id].changes.other).toMatchObject({show:true,timing:{offset:.3}});
  expect(effects[second.id]).toEqual([{node:"2",targets:[]},{node:"3",targets:["other"]}]);
});

test("hidden PowerPoint artwork holds its trigger but a missing target still fails", async () => {
  const theme = node("theme"), master = node("master");
  const drawing = new Drawing(theme, master, node("layout"), new Palette(theme, master),
    {save:async path => ({src:path})}, new Map(), 1);
  const hidden = node("grpSp", {}, node("cNvPr",{id:"2",hidden:"1"}),node("sp",{},node("cNvPr",{id:"3"})));
  expect(await drawing.layers(node("spTree",{},hidden), {} as DOMMatrix)).toEqual([]);
  const slide = {...page("s",[]),drawing};
  const data = structuredClone(emptyAnimation);
  for (const spid of ["2","3","4"]) {
    const xml = node("timing",{},node("cTn",{id:"5",nodeType:"afterEffect"},
      node("stCondLst",{},node("cond",{delay:"400"})),node("spTgt",{spid})));
    if (spid === "4") expect(() => builds(structuredClone(emptyAnimation),slide,xml)).toThrow("missing_animation_target");
    else builds(data,slide,xml);
  }
  expect(data.sequences.s.map(f => [f.automatic,f.delay])).toEqual([[true,.4],[true,.4]]);
});

test("empty click and timed holds survive between editable PowerPoint builds", () => {
  const original = structuredClone(emptyAnimation);
  original.sequences.s = ["enter","click","wait","exit"].map((id,i) => ({
    id, name:"", automatic:i === 2, delay:i === 2 ? .75 : 0,
  }));
  original.introduced["5"] = "enter";
  original.transitions.exit = { changes:{"5":{show:false}}, duration:.6, morphs:[], connect:[], disconnect:[] };
  const sheet = page("s", ["5"]);
  const initial = [{id:"s", x:0, y:0, width:1920, height:1080}, ...sheet.sheet.items];
  const steps = nativeBuilds(original, "s", initial)!;
  expect(steps.map(b => b.effects.length)).toEqual([1,0,0,1]);
  expect(original.transitions.enter).toBeUndefined();
  const root = node("sld");
  writeBuilds(root, steps, new Map([["5",5]]));
  const copy = structuredClone(emptyAnimation);
  const effects = builds(copy, sheet, root);
  expect(nativeBuilds(copy, "s", initial)).toEqual(steps);
  const revised = structuredClone(copy);
  revised.sequences.s[1].automatic = true;
  revised.sequences.s[2].delay = 1.25;
  const edits = timingEdits(copy, revised, {s:{part:"slide",shape:"",effects}})!;
  expect(writeTiming(root, edits.get("slide")!)).toBe(true);
  const updated = structuredClone(emptyAnimation);
  builds(updated, sheet, root);
  expect(updated.sequences.s.map(f => [f.automatic,f.delay])).toEqual([[false,0],[true,0],[true,1.25],[false,0]]);
});

test("PowerPoint reads back a shared entrance click, repeated blink and exit", () => {
  const xml = node("sld");
  const steps = [
    { delay: 100, automatic: false, effects: [{ target: "a", show: true, period: 1 }, { target: "b", show: true, period: 1 }] },
    { delay: 0, automatic: false, effects: [{ target: "a", blinks: 5, period: 200 }] },
    { delay: 0, automatic: false, effects: [{ target: "b", show: false, period: 1 }] },
  ];
  writeBuilds(xml, steps, new Map([["a", 5], ["b", 12]]));
  const imported = structuredClone(emptyAnimation);
  builds(imported, page("slide", ["5", "12"]), xml);
  const result = nativeBuilds(imported, "slide")!;
  expect(result.map(step => step.delay)).toEqual([100, 0, 0]);
  expect(result[0].effects.map(effect => effect.target)).toEqual(["5", "12"]);
  expect(result[1].effects).toEqual([{ target: "5", blinks: 5, period: 200 }]);
  expect(result[2].effects).toEqual([{ target: "12", show: false, period: 1 }]);
  expect(() => writeBuilds(node("sld"), steps, new Map())).toThrow("missing_animation_target");
});

import { setPictureOpacity } from "../src/api/import/write-pictures";

test("picture transparency belongs to the placement and edits replace its prior value", () => {
  const first = node("blip"), second = node("blip");
  setPictureOpacity(first, .5);
  setPictureOpacity(first, .25);
  setPictureOpacity(second, 1);
  expect(first.children.length).toBe(1);
  expect(first.children[0].localName).toBe("alphaModFix");
  expect(first.children[0].getAttribute("amt")).toBe("25000");
  expect(second.children.length).toBe(0);
  const box = { x: 0, y: 0, width: 125, height: 100, parent: "slide" };
  expect(shapePlan({ ...box, content: { kind: "image", src: "assets/example.PNG" } }, 1)?.preset).toBe("rect");
  expect(shapePlan({ ...box, content: { kind: "image", src: "assets/example.webp" } }, 1)).toBeUndefined();
});

test("manual breaks stay inside a paragraph build, including empty continuation rows", () => {
  const xml = node("sld"), slide = page("slide", ["10"]);
  const body = node("txBody", {}, node("p", {}, node("r"), node("br"), node("br"), node("r")), node("p"));
  slide.sheet.items[0].content = { kind: "text", text: "First\n\ncontinued\nSecond" };
  slide.drawing.textPositions.set("10", textPositions(body, false));
  const steps = [0, 1].map(paragraph => ({
    delay: 0, automatic: false, effects: [{ target: "10", paragraph, show: true, period: 1 }],
  }));
  writeBuilds(xml, steps, new Map([["10", 10]]));
  const data = structuredClone(emptyAnimation);
  builds(data, slide, xml);
  const ids = ["slide", ...data.sequences.slide.map(frame => frame.id)];
  expect(ids.map(id => data.transitions[id].changes["10"].paragraphs)).toEqual([
    [0,0,0,0], [1,1,1,0], [1,1,1,1],
  ]);
});

test("character emphasis follows nested bullets, embedded newlines and slide fields", () => {
  const slide = page("s", ["9"]), root = node("sld");
  const intro = node("t"), number = node("t"), word = node("t");
  intro.textContent = "a\nb";
  number.textContent = "12";
  word.textContent = "cat";
  const body = node("txBody", {},
    node("p", {}, node("r", {}, intro)),
    node("p", {}, node("pPr", {lvl:"2"}), node("fld", {type:"slidenum"}, number), node("r", {}, word)));
  const positions = textPositions(body, true);
  expect(positions.rows).toEqual([0,1,2]);
  expect(textPositions(body, false).rows).toEqual([0,2,3]);
  slide.drawing.textPositions.set("9", positions);
  const text = "a\u2028b\n\t\t" + pageField + "cat";
  const label = slide.sheet.items[0];
  label.content = {kind:"text",text};
  label.style = { ...defaultCircle, typography:{ ...defaultType, bullet:"disc" } };
  Object.assign(slide.drawing, {palette:new Palette(node("theme"), node("master"))});
  writeBuilds(root, ["#FF0000","#00FF00"].map(color => ({
    automatic:false, delay:0, effects:[{target:"9",period:1000,paint:{attribute:"style.color",color}}],
  })), new Map([["9",9]]));
  const targets = root.getElementsByTagNameNS("*","spTgt");
  targets[0].append(node("txEl",{},node("charRg",{st:"6",end:"9"})));
  targets[1].append(node("txEl",{},node("charRg",{st:"4",end:"5"})));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const [first,second] = data.sequences.s.map(({id}) => data.transitions[id].changes["9"]);
  const cat = {start:text.length-3,end:text.length,fill:"#FF0000"};
  expect(first.style.typography.runs).toEqual([cat]);
  expect(second.style.typography.runs).toEqual([{start:6,end:cat.start,fill:"#00FF00"},cat]);
});

test("page fields in an animated label keep their own ink and shift the following runs for display only", () => {
  const text = pageField + " of " + pageField + " cat";
  const runs = [{start:0, end:pageField.length, bold:true}, {start:text.length-3,end:text.length,fill:"#FF0000"}];
  const item = { ...page("s", ["9"]).sheet.items[0], content:{kind:"text" as const,text},
    style:{...defaultCircle, typography:{ ...defaultType, runs }} };
  const display = expandPageField(item, 12);
  expect(display.content).toEqual({kind:"text",text:"12 of 12 cat"});
  expect(display.style?.typography?.runs).toEqual([{start:0,end:2,bold:true},{start:9,end:12,fill:"#FF0000"}]);
  expect(item.style.typography.runs[1].end).toBe(text.length);
});

test("each paragraph build targets only rows changed on that click", () => {
  const xml = node("sld"), slide = page("slide", ["10"]);
  slide.sheet.items[0].content = { kind: "text", text: "First\nSecond\nThird" };
  const steps = [[0], [1, 2]].map(indices => ({
    delay: 0, automatic: false, effects: indices.map(paragraph => ({ target: "10", paragraph, show: true, period: 1 })),
  }));
  writeBuilds(xml, steps, new Map([["10", 10]]));
  const data = structuredClone(emptyAnimation);
  builds(data, slide, xml);
  expect(data.transitions.slide.changes["10"].paragraphs).toEqual([0, 0, 0]);
  expect(nativeBuilds(data, "slide")).toEqual(steps);
  expect(xml.getElementsByTagNameNS("*", "bldP").length).toBe(1);
});

test("nested native groups preserve slide coordinates and leaf animation IDs", () => {
  const tree = node("spTree"), root = node("sld", {}, node("cSld", {}, tree));
  const ids = new Map<string, number>();
  const insertions = [["outer", "inner"], ["outer", "inner"], ["outer"], []].map((groups, i) => ({
    key: String(i), item: { x: 10 + i * 100, y: -50, width: 80, height: 40, parent: "slide",
      groups, content: { kind: "rectangle" as const } },
  }));
  expect(writeSlide(root, { insertions }, .5, undefined, ids)).toBe(true);
  const groups = tree.getElementsByTagNameNS("*", "grpSp");
  expect(groups.length).toBe(2);
  expect(tree.children.length).toBe(2);
  for (const [i, group] of Array.from(groups).entries()) {
    const transform = group.getElementsByTagNameNS("*", "xfrm")[0];
    expect(Array.from(transform.children, n => n.localName)).toEqual(["off", "ext", "chOff", "chExt"]);
    for (const index of [0, 2]) {
      expect(transform.children[index].getAttribute("y")).toBe("-100");
      expect(transform.children[index + 1].getAttribute("cx")).toBe(i ? "360" : "560");
    }
  }
  expect([ids.get("outer"), ids.get("inner")]).toEqual([1, 2]);
  expect(insertions.map(({key}) => ids.get(key))).toEqual([3, 4, 5, 6]);
});

test("groups split across unrelated layers preserve the stacking order", () => {
  const tree = node("spTree"), root = node("sld", {}, node("cSld", {}, tree));
  const insertions = [["g"], [], ["g"], ["g"]].map(groups => ({ item: {
    x: 0, y: 0, width: 80, height: 40, parent: "slide", groups, content: { kind: "circle" as const },
  }}));
  expect(writeSlide(root, { insertions })).toBe(true);
  expect(Array.from(tree.children, n => n.localName)).toEqual(["sp", "sp", "sp", "sp"]);
});

import { presentationTimings, writeTransition } from "../src/player/powerpoint-transitions";

test("a configured Random variant writes its concrete native transition without losing builds", () => {
  const data = structuredClone(emptyAnimation);
  connect(data,page("a",[]),page("b",[],node("transition",{},node("random"))));
  const next = structuredClone(data);
  Object.values(next.slideLinks!)[0].effect = {kind:"random",variant:"split",dir:"in",orient:"vert"};
  const edits = timingEdits(data,next,{a:{part:"one",shape:""},b:{part:"two",shape:""}})!;
  const builds = node("timing");
  const root = node("sld",{},node("transition",{},node("random")),builds);
  expect(writeTiming(root,edits.get("two")!)).toBe(true);
  expect(root.children[1]).toBe(builds);
  const splits = Array.from(root.getElementsByTagNameNS("*","split"));
  expect(splits.map(el => [el.getAttribute("dir"),el.getAttribute("orient")])).toEqual([["in","vert"],["in","vert"]]);
});

test("native page effects survive both Office branches and the final build keeps its hold", () => {
  for (const kind of slideEffects) {
    const animation = structuredClone(emptyAnimation);
    const attrs: Record<string,string> = {};
    if (kind === "cut") attrs.thruBlk = "1";
    if (kind === "randomBar") attrs.dir = "vert";
    if (kind === "wheel") attrs.spokes = "4";
    if (kind === "split") Object.assign(attrs, { dir: "in", orient: "vert" });
    if (kind === "push") attrs.dir = "d";
    const transition = node("transition", { "p14:dur": "900" }, node(kind, attrs));
    connect(animation, page("a", []), page("b", [], transition));
    animation.sequences.b = [{ id: "build", delay: 0, automatic: false, name: "" }];
    animation.endDelays = { b: .5 };
    const deck = { ...emptyScene, order: ["a", "b"], animation };
    for (const split of [true, false]) {
      const { pages } = presentationTimings(deck, split);
      const root = node("sld");
      expect(writeTransition(root, pages.get(2)!)).toBe(true);
      const effects = Array.from(root.getElementsByTagNameNS("*", kind));
      expect(effects).toHaveLength(kind === "flash" ? 1 : 2);
      if (kind === "flash") {
        expect(effects[0].namespaceURI).toBe("http://schemas.microsoft.com/office/powerpoint/2010/main");
        expect(root.getElementsByTagNameNS("*", "fade")).toHaveLength(1);
      }
      for (const effect of effects) {
        for (const [key, value] of Object.entries(attrs)) expect(String(effect.getAttribute(key))).toBe(value);
      }
      expect(pages.get(2)?.duration).toBe(.9);
      expect(pages.get(split ? 3 : 2)?.advance).toEqual({automatic: true, delay: .5});
      if (split) expect(pages.get(2)?.advance).toBeUndefined();
    }
  }
});

test("native slide transitions span split builds, share Morph identities and advance from the source", () => {
  const animation = structuredClone(emptyAnimation);
  animation.sequences.a = [{ id: "build", delay: 0, automatic: false, name: "" }];
  animation.slideLinks = {
    ab: { from: "a", to: "b", automatic: false, delay: 0 },
    bc: { from: "b", to: "c", automatic: true, delay: .8 },
    cd: { from: "c", to: "d", automatic: false, delay: 0, throughBlack: true },
  };
  for (const [key, { from, to }] of Object.entries(animation.slideLinks)) {
    animation.transitions[key] = {
      duration: .7, ease: "linear", connect: [], disconnect: [], changes: { [to]: {} },
      morphs: key === "cd" ? [] : [{ from: from + "1", to: to + "1", mode: "move", unit: "word", matching: "content" }],
    };
  }
  const deck = { ...emptyScene, order: ["a", "b", "c", "d"], animation };
  for (const split of [true, false]) {
    const { pages, names } = presentationTimings(deck, split);
    const at = split ? 3 : 2;
    expect([...pages.keys()]).toEqual([at, at + 1, at + 2]);
    expect([...names.values()]).toEqual(["!!a1", "!!a1", "!!a1"]);
    const root = node("sld", {}, node("timing"));
    expect(writeTransition(root, pages.get(at)!)).toBe(true);
    expect(root.children[0].localName).toBe("AlternateContent");
    expect(root.getElementsByTagNameNS("*", "morph")[0].getAttribute("option")).toBe("byWord");
    const branches = root.getElementsByTagNameNS("*", "transition");
    expect(branches[0].getAttribute("p14:dur")).toBe("700");
    expect(Array.from(branches, branch => branch.getAttribute("advTm"))).toEqual(["800", "800"]);
    const black = node("sld");
    writeTransition(black, pages.get(at + 2)!);
    expect(Array.from(black.getElementsByTagNameNS("*", "fade"), n => n.getAttribute("thruBlk"))).toEqual(["1", "1"]);
  }
});

import { paragraphStyle, readBullet, writeBullet } from "../src/api/import/list";

test("nested paragraphs inherit their own master level unless explicitly suppressed", () => {
  const master = node("bodyStyle", {}, node("lvl1pPr", {}, node("buAutoNum")),
    node("lvl2pPr", {}, node("buChar", { char: "•" }), node("defRPr", { sz: "2800" })));
  const local = node("sp", {}, node("txBody", {}, node("lstStyle", {},
    node("lvl2pPr", {}, node("defRPr", { i: "1" })))));
  const sources = [local, master];
  const nested = paragraphStyle(node("p", {}, node("pPr", { lvl: "1" })), sources);
  expect(nested.depth).toBe(1);
  expect(nested.defaults[1]?.getAttribute("i")).toBe("1");
  expect(nested.defaults[3]?.getAttribute("sz")).toBe("2800");
  expect(readBullet(...nested.cascade)).toBe("disc");
  expect(readBullet(...paragraphStyle(node("p"), sources).cascade)).toBe("number");
  const plain = node("p", {}, node("pPr", {}, node("buNone")));
  expect(readBullet(...paragraphStyle(plain, sources).cascade)).toBe("none");
});

test("native list paragraphs preserve every marker and hanging indent in slide units", () => {
  for (const bullet of ["number", "disc", "ring", "diamond", "square", "dash"] as const) {
    const p = node("p");
    const type = { ...defaultType, size: 34, bulletGap: 18, bulletFont: "Arial", bullet };
    writeBullet(p, 1, { type, fill: "#123456", scale: .5 });
    const props = p.children[0];
    expect(readBullet(props)).toBe(bullet);
    expect(props.children[0].getAttribute("typeface")).toBe("Arial");
    expect(props.getAttribute("lvl")).toBe("1");
    expect(props.getAttribute("marL")).toBe("208");
    expect(props.getAttribute("indent")).toBe("-104");
  }
  expect(readBullet(node("pPr", {}, node("buNone")))).toBe("none");
});

import { motionTravel } from "../src/api/cels/motion-travel";
import { readMotionPath, writeMotionPath } from "../src/api/import/motion";
import { motionOffset, motionProgress, motionPath } from "../src/api/cels/motion";

test("PowerPoint paths retain absolute offsets across clicks without hiding their targets", () => {
  const data = structuredClone(emptyAnimation);
  const slide = page("slide", ["a"]);
  Object.assign(slide.sheet, { width: 1920, height: 1080 });
  Object.assign(slide.sheet.items[0], { x: 400, y: 240 });
  const paths = ["M 0 0 L .15 0 E", "M .15 0 l 0 .25 E", "M 0 0 C .1 -.25 .2 -.25 .3 0 E"];
  builds(data, slide, node("timing", {}, ...paths.map(path => node("cTn", { nodeType:"clickEffect", presetClass:"path" },
    node("animMotion", { path }, node("cBhvr", {}, node("cTn", {dur:"1000"}), node("spTgt", {spid:"a"})))))));
  expect(data.transitions.slide?.changes.a?.show).toBeUndefined();
  const [a,b,c] = data.sequences.slide.map(f => data.transitions[f.id].changes.a);
  expect(a).toMatchObject({x:688,y:240});
  expect(b).toMatchObject({x:688,y:510});
  expect(c).toMatchObject({x:976,y:240});
  const p = motionProgress(c.motion, .1);
  expect(688 + (976-688)*p + motionOffset(c.motion!, p, "x")).toBeCloseTo(438, 0);
  expect(510 - 270*.5 + motionOffset(c.motion!, .5, "y")).toBeCloseTo(37.5);
  const { nodes } = motionPath({x:688,y:510}, {x:976,y:240}, c.motion);
  expect(nodes).toHaveLength(2);
  expect(nodes[0]).toMatchObject({x:400,y:240,handle:{x:192,y:-270}});

  const steps = nativeBuilds(data, "slide", [
    { id:"slide", x:2500, y:-400, width:1920, height:1080 },
    { id:"a", x:2900, y:-160, width:500, height:500 },
  ])!;
  const xml = node("sld");
  writeBuilds(xml, steps, new Map([["a", 9]]));
  const again = structuredClone(emptyAnimation);
  slide.drawing.targets.set("9", slide.sheet.items);
  builds(again, slide, xml);
  expect(again.sequences.slide.map(f => again.transitions[f.id].changes.a)).toEqual([a,b,c]);
});

test("an empty path holds the preceding position and consumes its full click", () => {
  const data = structuredClone(emptyAnimation);
  const slide = page("s", ["a"]);
  Object.assign(slide.sheet, { width:1000, height:500 });
  const paths = ["M 0 0 L 0.15 0 E", "", "   "];
  builds(data, slide, node("timing", {}, ...paths.map(path => node("cTn", {nodeType:"clickEffect",presetClass:"path"},
    node("animMotion", {path}, node("cBhvr", {}, node("cTn", {dur:"1000"}), node("spTgt", {spid:"a"})))))));
  const changes = data.sequences.s.map(f => data.transitions[f.id].changes.a);
  expect(changes).toHaveLength(3);
  for (const hold of changes.slice(1)) {
    expect(hold).toMatchObject({x:changes[0].x,y:changes[0].y,timing:{duration:1}});
    expect(motionOffset(hold.motion!, .5, "x")).toBe(0);
  }
});

test("a second move skips the gap and preserves both editable segments on export", () => {
  const size = { width:1000, height:500 };
  const start = {x:0,y:0}, end = {x:200,y:150};
  const knots = readMotionPath("M 0 0 L 0.1 0 m 0 0.3 l 0.1 0 E", size)!;
  const motion = motionTravel(knots, size, start)!;
  expect(motion.nodes.map(n => n.at)).toEqual([0,.5,.5,1]);
  for (const p of [.499, .501]) {
    expect(150*p + motionOffset(motion,p,"y")).toBeCloseTo(p < .5 ? 0 : 150);
  }
  expect(motionPath(start,end,motion).nodes[2]).toMatchObject({move:true,x:100,y:150});
  expect(writeMotionPath(start,end,size,motion)).toBe("M 0 0 L 0.1 0 M 0.1 0.3 L 0.2 0.3 E");
  const terminal = motionTravel(readMotionPath("M 0 0 L 0.1 0 M 0.2 0.3 E", size)!,size,start)!;
  expect(motionOffset(terminal,1,"y")).toBe(0);
  expect(readMotionPath("M 0 0 m 0.2 0.3 E",size)?.map(n=>n.x)).toEqual([200,200]);
});

test("a partial curved path holds its bend before a second path and survives rebuild", () => {
  const slide = page("s", ["9"]);
  Object.assign(slide.sheet, { width:1000, height:500 });
  const ids = new Map([["9",9]]);
  const root = node("sld");
  const steps = [
    {path:"M 0 0 C 0 1 1 1 1 0 E",cycles:1.5},
    {path:"M 0.5 0.75 L 1 1 E"},
  ].map(effect => ({automatic:false,delay:0,effects:[{target:"9",period:1000,...effect}]}));
  writeBuilds(root,steps,ids);
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const next = data.transitions[data.sequences.s[1].id].changes["9"];
  expect(motionOffset(next.motion!,0,"x")).toBeCloseTo(0);
  expect(motionOffset(next.motion!,0,"y")).toBeCloseTo(0);
  const saved = nativeBuilds(data,"s",[{ ...slide.sheet,x:0,y:0 },...slide.sheet.items])!;
  expect(saved).toEqual(steps);
});

test("relative path segments close in slide space and reject incomplete commands", () => {
  const size = { width: 800, height: 400 };
  const nodes = readMotionPath("m 0 0 l 1e-1 0 l 0 .3 Z E", size)!;
  expect(nodes.map(n => [n.x,n.y])).toEqual([[0,0],[80,0],[80,120],[0,0]]);
  const path = motionTravel(nodes, size, { x:0,y:0 })!;
  expect(path.nodes[2].at / path.nodes[1].at).toBeCloseTo(4);
  expect(readMotionPath("M 0 0 C 1 2 3 E", size)).toBeUndefined();
  expect(readMotionPath("M 0 0 Z E", size)).toBeUndefined();
  expect(readMotionPath("M 0 0 Z 1 2 E", size)).toBeUndefined();
});

test("motion paths skip collapsed bends, preserve loops and keep stationary clicks", () => {
  const slide = page("s", ["9"]);
  Object.assign(slide.sheet, { width:1000, height:500 });
  const xml = node("sld");
  const paths = [
    "M 0 0 L 0 0 E",
    "M 0 0 C 0 0 0 0 0 0 E",
    "m 0 0 .1 0 .1 0 c 0 0 0 0 0 0 .2 .3 -.2 .3 0 0 E",
  ];
  writeBuilds(xml, paths.map(path => ({
    automatic:false, delay:0, effects:[{target:"9", period:1000, path}],
  })), new Map([["9",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data, slide, xml);
  const changes = data.sequences.s.map(f => data.transitions[f.id].changes["9"]);
  expect(changes).toHaveLength(3);
  for (const change of changes.slice(0, 2)) {
    expect(change.timing?.duration).toBe(1);
    expect(change.motion).toMatchObject({nodes:[{at:0},{at:1}]});
  }
  const loop = changes[2].motion!;
  expect(loop).toMatchObject({nodes:[{at:0},{},{},{at:1}]});
  expect(motionOffset(loop, .75, "y")).toBeGreaterThan(0);
});

test("signed PowerPoint spins accumulate without an entrance or a shortest-turn reversal", () => {
  const xml = node("sld");
  const steps = [360, -540].map(angle => ({
    automatic: false, delay: 0, effects: [{target:"9", period:1000, spin:angle*60000}],
  }));
  writeBuilds(xml, steps, new Map([["9", 9]]));
  expect(Array.from(xml.getElementsByTagNameNS("*", "attrName"), n => n.textContent)).toEqual(["r", "r"]);
  const data = structuredClone(emptyAnimation), slide = page("s", ["9"]);
  slide.sheet.items[0].rotation = 30;
  builds(data, slide, xml);
  expect(data.transitions.s?.changes["9"]?.show).toBeUndefined();
  expect(data.sequences.s.map(f => data.transitions[f.id].changes["9"].rotation)).toEqual([390, -150]);
  const box = {x:0,y:0,width:100,height:100};
  expect(nativeBuilds(data, "s", [{...box,id:"s"},{...box,id:"9",rotation:30}])).toEqual(steps);
});

test("absolute group turns preserve member angles and account for the preceding spin", () => {
  const root = node("sld"), slide = page("s", ["a","b"]);
  const items = slide.sheet.items;
  items[1].x = 300;
  items[0].rotation = 45;
  items[1].rotation = -15;
  items.forEach(item => item.groups = ["g"]);
  slide.drawing.targets.set("7", items);
  slide.drawing.targetAngles.set("7", 30);
  writeBuilds(root, [90, 120, 30].map(turn => ({automatic:false,delay:0,effects:[
    {target:"g",spin:turn*60000,period:1000},
  ]})), new Map([["g",7]]));
  for (const spin of Array.from(root.getElementsByTagNameNS("*","animRot")).slice(1)) {
    spin.setAttribute("to", spin.getAttribute("by")!);
    spin.removeAttribute("by");
  }
  const data = structuredClone(emptyAnimation);
  builds(data, slide, root);
  const [first, hold, last] = data.sequences.s.map(f => data.transitions[f.id].changes);
  expect(hold).toEqual(first);
  for (const item of items) {
    expect(last[item.id].rotation).toBe(item.rotation);
    expect(last[item.id].x).toBeCloseTo(item.x);
    expect(last[item.id].y).toBeCloseTo(item.y);
  }
});

test("a signed group Spin carries every member around one pivot and rebuilds as one effect", () => {
  const root = node("sld"), slide = page("s", ["a","b"]);
  const items = slide.sheet.items;
  items[1].x = 300;
  items.forEach(item => item.groups = ["g"]);
  slide.drawing.targets.set("7", items);
  const steps = [90, -270, -90].map((turn,i) => ({automatic:false,delay:0,effects:[
    {target:"g",spin:turn*60000,period:1000,...(i === 1 && {autoReverse:true})},
  ]}));
  writeBuilds(root, steps, new Map([["g",7]]));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const [first, reverse, last] = data.sequences.s.map(f => data.transitions[f.id]);
  expect(first.changes.a.x).toBeCloseTo(150);
  expect(first.changes.a.y).toBeCloseTo(-150);
  expect(first.changes.b.y).toBeCloseTo(150);
  const objects = Object.fromEntries(items.map(item => [item.id, {...item,parent:"s"}]));
  const halfway = groupCenters(objects,first,.5,1);
  expect(halfway.get("a")!.x).toBeCloseTo(200 - 150/Math.sqrt(2));
  expect(halfway.get("b")!.y).toBeCloseTo(20 + 150/Math.sqrt(2));
  expect(reverse.changes.a.rotation).toBe(-180);
  expect(last.changes.a.rotation).toBe(0);
  expect(last.changes.a.x).toBeCloseTo(0);
  expect(last.changes.b.x).toBeCloseTo(300);
  const initial = [{id:"s",x:0,y:0,width:1920,height:1080},...items];
  const rebuilt = node("sld");
  writeBuilds(rebuilt,nativeBuilds(data,"s",initial)!,new Map([["g",7],["a",2],["b",3]]));
  expect(Array.from(rebuilt.getElementsByTagNameNS("*","animRot"), el => Number(el.getAttribute("by"))))
    .toEqual(steps.map(step => step.effects[0].spin));
  expect(Array.from(rebuilt.getElementsByTagNameNS("*","spTgt"), el => el.getAttribute("spid"))).toEqual(["7","7","7"]);
  last.changes.b.x = 310;
  expect(nativeBuilds(data,"s",initial)).toBeUndefined();
});

test("a group can finish dimming while its signed turn continues", () => {
  const root = node("sld"), slide = page("s", ["a","b"]);
  const items = slide.sheet.items;
  items[1].x = 300;
  items.forEach(item => item.groups = ["g"]);
  slide.drawing.targets.set("7", items);
  writeBuilds(root, [{automatic:false, delay:0, effects:[
    {target:"g",spin:-270*60000,period:1000}, {target:"g",temporaryOpacity:.5,period:500},
  ]}], new Map([["g",7]]));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const step = data.transitions[data.sequences.s[0].id];
  const objects = Object.fromEntries(items.map(item => [item.id, {...item,parent:"s"}]));
  const halfway = groupCenters(objects,step,.5,1);
  expect(halfway.get("a")!.x).toBeCloseTo(200 + 150/Math.sqrt(2));
  expect(halfway.get("a")!.y).toBeCloseTo(20 + 150/Math.sqrt(2));
  const initial = [{id:"s",x:0,y:0,width:1920,height:1080},...items];
  const effects = nativeBuilds(data,"s",initial)![0].effects;
  expect(effects.filter(e => e.target === "a")).toMatchObject([
    {group:"g",period:500,temporaryOpacity:.5}, {group:"g",period:1000,spin:-270*60000},
  ]);
  for (const patch of Object.values(step.changes)) patch.rotationTiming!.autoReverse = true;
  expect(groupCenters(objects,step,1,1).get("a")!.x).toBeCloseTo(50);
});

test("smooth PowerPoint starts and stops retain asymmetric rates when rebuilt", () => {
  const xml = node("sld");
  const steps = [{ automatic:false, delay:0, effects:[{
    target:"9", period:1000, spin:21600000, ramp:[.3,.1] as [number, number],
  }] }];
  writeBuilds(xml, steps, new Map([["9", 9]]));
  const data = structuredClone(emptyAnimation);
  builds(data, page("s", ["9"]), xml);
  const timing = linkTiming(data.transitions[data.sequences.s[0].id], "9");
  for (const [time, angle] of [[.1,25/6],[.3,67.5],[.5,157.5],[.9,337.5]]) {
    expect(360 * linkProgress(timing, time, 1)).toBeCloseTo(angle);
  }
  const box = {x:0,y:0,width:100,height:100};
  const items = [{...box,id:"s"},{...box,id:"9"}];
  expect(nativeBuilds(data, "s", items)).toEqual(steps);
  const change = data.transitions[data.sequences.s[0].id].changes["9"];
  for (const [lo, hi, start, end] of [[.1, .5, .5, 0], [.3, .7, 0, 0], [.8, 1, 0, .5], [.92, .98, 0, 1]]) {
    change.timing!.rampRange = [lo, hi];
    const rebuilt = nativeBuilds(data, "s", items)![0].effects[0];
    expect(rebuilt.ramp![0]).toBeCloseTo(start);
    expect(rebuilt.ramp![1]).toBeCloseTo(end);
    expect(rebuilt.period).toBe(1000);
  }
});

test("PowerPoint blinds keep their axis when entering and exiting on the same layer", () => {
  const steps = ["horizontal", "vertical"].flatMap(axis => [true, false].map(show => ({
    automatic: false, delay: 0, effects: [{ target: "9", period: 1000, show, filter: `blinds(${axis})` }],
  })));
  const xml = node("sld");
  writeBuilds(xml, steps, new Map([["9", 9]]));
  const data = structuredClone(emptyAnimation);
  builds(data, page("s", ["9"]), xml);
  const changes = data.sequences.s.map(f => data.transitions[f.id].changes["9"]);
  expect(changes.map(c => c.show ? c.appear : c.disappear)).toEqual([
    "blindsHorizontal", "blindsHorizontal", "blindsVertical", "blindsVertical",
  ]);
  expect(nativeBuilds(data, "s")).toEqual(steps);
});

test("wipes and fades release their masks before the next click on the same object", () => {
  const xml = node("sld");
  const steps = ["wipe(up)", "wipe(right)", "fade"].map((filter, i) => ({
    automatic:false, delay:0, effects:[{target:"9", period:1000, show:i !== 1, filter}],
  }));
  writeBuilds(xml, steps, new Map([["9", 9]]));
  for (const effect of xml.getElementsByTagNameNS("*","animEffect")) {
    expect(effect.getElementsByTagNameNS("*","cTn")[0].getAttribute("fill")).toBe("remove");
  }
  const data = structuredClone(emptyAnimation);
  builds(data, page("s", ["9"]), xml);
  const [a,b,c] = data.sequences.s.map(f => data.transitions[f.id].changes["9"]);
  expect([a.appear,b.disappear,c.appear]).toEqual(["wipeTop","wipe","fade"]);
  expect(nativeBuilds(data, "s")).toEqual(steps);
});

import { artworkBox, latex } from "../src/api/import/equation";

test("Office Math distinguishes DrawingML wrappers, upright variables and empty cells", () => {
  const math = "http://schemas.openxmlformats.org/officeDocument/2006/math";
  const text = (textContent: string) => Object.assign(node("t"), { textContent });
  const letter = Object.assign(node("r", {}, node("rPr", {}, Object.assign(node("sty"), {
    getAttributeNS: () => "p",
  })), text("w")), { namespaceURI: math });
  const matrix = Object.assign(node("m", {}, node("mPr"), node("mr", {}, node("e", {}, letter),
    node("e"), node("e", {}, text("x")))), { namespaceURI: math });
  expect(latex(node("m", {}, node("oMath", {}, matrix)))).toBe("\\begin{matrix}\\mathrm{w} &  & x\\end{matrix}");
  expect(latex(node("rad", {}, node("deg", {}, text("3")), node("e", {}, text("x"))))).toBe("\\sqrt[3]{x}");
  expect(latex(node("r", {}, node("rPr", {b:"1"}), text("Choice 1:")))).toBe("\\mathbfsf{Choice~1:}");
  expect(latex(text("a_b&c"))).toBe("a\\_b\\&c");
});

import { writeEquation } from "../src/api/import/write-equation";
import { Palette } from "../src/api/import/paint";
import { mathML } from "../vendor/mathjax/tex.js";

test("hyperlinks use the master link color without recoloring adjacent text", () => {
  const theme = node("theme", {}, node("clrScheme", {},
    node("accent2", {}, node("srgbClr", {val:"169C9A"}))));
  const palette = new Palette(theme, node("master", {}, node("clrMap", {hlink:"accent2"})));
  const ink = node("solidFill", {}, node("srgbClr", {val:"102030"}));
  const link = node("hlinkClick", {"r:id":"rId5"});
  expect(palette.paint(node("rPr", {}, ink, link), "#000000")).toBe("#169C9A");
  expect(palette.paint(node("rPr", {}, link), "#000000")).toBe("#169C9A");
  expect(palette.paint(node("rPr", {}, ink), "#000000")).toBe("#102030");
  expect(new Palette(theme, node("master")).paint(node("rPr", {}, ink, link), "#000000")).toBe("#102030");
});

test("Office delimiters typeset before variables and retain editable middle arguments", () => {
  const entry = (textContent: string) => node("e", {}, Object.assign(node("t"), {textContent}));
  const field = (key: string, mark: string) => node(key, {"m:val":mark});
  for (const [left, right] of [["⟨","⟩"],["⌊","⌋"],["⌈","⌉"],["‖","‖"],["","}"],["↑","↓"],["⟮","⟯"]]) {
    const props = node("dPr", {}, field("begChr",left), field("endChr",right), field("sepChr","‖"));
    const source = latex(node("d", {}, props, entry("x"), entry("y")));
    expect(mathML(source + "z")).toMatch(/<mi>x<\/mi>[\s\S]*&#x2016;[\s\S]*<mi>y<\/mi>[\s\S]*<mi>z<\/mi>/);
  }
  const fixed = node("dPr", {}, field("grow","0"), field("sepChr",""));
  expect(latex(node("d", {}, fixed, entry("x"), entry("y")))).toBe("(xy)");
  const atom = (tag: string, textContent: string, mode = "") =>
    Object.assign(node(tag, {"data-mjx-texclass":mode}), {textContent});
  const row = node("mrow", {"data-mjx-texclass":"INNER"}, atom("mo","⟨","OPEN"),
    atom("mi","x"), atom("mrow","","CLOSE"), atom("mo","‖"), atom("mrow","","OPEN"),
    atom("mi","y"), atom("mo","⟩","CLOSE"));
  const body = node("txBody");
  writeEquation(body, {root:node("math", {}, row), fill:"#0D1821", size:2400});
  expect(latex(body.getElementsByTagNameNS("*","oMath")[0]).trim()).toBe("\\left\\langle x\\middle\\Vert y\\right\\rangle");
});

test("Office fractions retain their layout when the editable source is typeset", () => {
  const token = (textContent: string) => Object.assign(node("t"), { textContent });
  for (const [type, source] of [
    ["bar", "\\frac{a}{b}"], ["noBar", "\\genfrac{}{}{0pt}{}{a}{b}"],
    ["lin", "{a}/{b}"], ["skw", "{}^{a}\\!\\big/\\!{}_{b}"],
  ]) {
    const fraction = node("f", {}, node("fPr", {}, node("type", {"m:val":type})),
      node("num", {}, token("a")), node("den", {}, token("b")));
    expect(latex(fraction)).toBe(source);
    expect(mathML(latex(fraction))).toMatch(/<mi>a<\/mi>[\s\S]*<mi>b<\/mi>/);
  }
  const body = node("txBody");
  const root = node("math", {}, node("mfrac", {linethickness:"0pt"},
    Object.assign(node("mi"), {textContent:"n"}), Object.assign(node("mi"), {textContent:"k"})));
  writeEquation(body, {root, fill:"#0D1821", size:2400});
  expect(latex(body.getElementsByTagNameNS("*","oMath")[0])).toBe("\\genfrac{}{}{0pt}{}{n}{k}");
});

test("Office left scripts precede their base and hidden degrees stay hidden", () => {
  const part = (name: string, textContent: string) => node(name, {}, Object.assign(node("t"), {textContent}));
  const isotope = node("sPre", {}, part("sub","6"), part("sup","14"), part("e","C"));
  expect(latex(isotope)).toBe("{}_{6}^{14}{C}");
  expect(mathML(latex(isotope))).toContain("<msubsup>");
  const root = node("rad", {}, node("radPr", {}, node("degHide", {"m:val":"1"})), part("deg","3"), part("e","x"));
  expect(latex(root)).toBe("\\sqrt{x}");
});

test("Office grouping braces keep the alphabet and position of editable terms", () => {
  for (const [side, symbol, variant, command] of [
    ["over", "⏞", "double-struck", "mathbb"],
    ["under", "⏟", "bold-script", "mathbfscr"],
    ["over", "⏞", "monospace", "mathtt"],
    ["under", "⏟", "fraktur", "mathfrak"],
    ["over", "⏞", "sans-serif-bold-italic", "mathbfsfit"],
  ]) {
    const term = Object.assign(node("mi", {mathvariant: variant}), {textContent: "R"});
    const mark = Object.assign(node("mo"), {textContent: symbol});
    const root = node("math", {}, node("m"+side, {}, term, mark));
    const body = node("txBody");
    writeEquation(body, { root, fill: "#0D1821", size: 3600 });
    const math = body.getElementsByTagNameNS("*","oMath")[0];
    expect(math.getElementsByTagNameNS("*","groupChr")).toHaveLength(1);
    const source = latex(math);
    expect(source).toBe("\\"+side+"brace{\\"+command+"{R}}");
    const edited = mathML(source.replace("R", "Q"));
    expect(edited).toContain("<m"+side+">");
    expect(edited).toContain('mathvariant="'+variant+'">Q</mi>');
  }
  const arg = node("e", {}, Object.assign(node("t"), {textContent: "x"}));
  expect(latex(node("groupChr", {}, arg))).toBe("\\underbrace{x}");
  expect(latex(node("groupChr", {}, node("groupChrPr", {}, node("chr", {"m:val":""})), arg))).toBe("x");
});

test("Office equation boxes and invisible spacing survive a native equation rewrite", () => {
  const x = Object.assign(node("mi"), { textContent: "x" });
  const root = node("math", {}, node("menclose", {notation:"box"}, x),
    node("mphantom", {}, x),
    node("mpadded", {height:"0", depth:"0"}, node("mphantom", {}, x)),
    node("mpadded", {width:"0"}, node("mphantom", {}, x)),
    node("mpadded", {height:"0"}, x), node("mpadded", {depth:"0"}, x),
    node("mpadded", {height:"0", depth:"0"}, x), node("mpadded", {width:"0"}, x));
  const body = node("txBody");
  writeEquation(body, {root, fill:"#0D1821", size:2400});
  expect(body.getElementsByTagNameNS("*","phant")).toHaveLength(7);
  const source = latex(body.getElementsByTagNameNS("*","oMath")[0]);
  expect(source).toBe(String.raw`\boxed{x}\phantom{x}\hphantom{x}\vphantom{x}\smash[t]{x}\smash[b]{x}\smash{x}\rlap{x}`);
  expect(mathML(source)).toContain('<menclose notation="box">');
  const term = node("e", {}, Object.assign(node("t"), {textContent:"x"}));
  expect(latex(node("phant", {}, term))).toBe("x");
  expect(latex(node("phant", {}, node("phantPr", {}, node("show", {"m:val":"off"}), node("zeroDesc")), term)))
    .toBe("\\smash[b]{\\phantom{x}}");
  expect(latex(node("borderBox", {}, node("borderBoxPr", {}, node("hideTop")), term)))
    .toBe("\\enclose{bottom left right}{x}");
});

test("all combinations of Office equation borders and strikes retain their visible marks", () => {
  const flags = ["hideTop", "hideBot", "hideLeft", "hideRight", "strikeH", "strikeV", "strikeBLTR", "strikeTLBR"];
  const marks = ["top", "bottom", "left", "right", "horizontalstrike", "verticalstrike", "updiagonalstrike", "downdiagonalstrike"];
  const x = Object.assign(node("t"), { textContent: "x" });
  for (let mask = 0; mask < 256; mask++) {
    const active = flags.filter((_, i) => !!(mask & (1 << i)) !== (i < 4));
    const props = node("borderBoxPr", {}, ...active.map(flag => node(flag, {"m:val":"on"})));
    const source = latex(node("borderBox", {}, props, node("e", {}, x)));
    const notation = mathML(source).match(/<menclose notation="([^"]+)"/)?.[1];
    const expected = marks.filter((_, i) => mask & (1 << i));
    expect(notation === "box" ? marks.slice(0, 4) : notation?.split(" ") ?? []).toEqual(expected);
    if (!notation) continue;
    const body = node("txBody");
    const root = node("math", {}, node("menclose", {notation}, Object.assign(node("mi"), { textContent: "x" })));
    writeEquation(body, {root, fill:"#0D1821", size:2400});
    const written = body.getElementsByTagNameNS("*","borderBoxPr")[0];
    expect(Array.from(written.children, c => c.localName)).toEqual([...active, "ctrlPr"]);
    expect(latex(body.getElementsByTagNameNS("*","oMath")[0])).toBe(source);
  }
});

test("Office accents and bars keep their operands when equations are edited", () => {
  const token = (textContent: string) => Object.assign(node("mi"), { textContent });
  const mark = (textContent: string) => Object.assign(node("mo"), { textContent });
  const root = node("math", {},
    node("mover", {}, token("v"), mark("→")),
    node("mover", {}, node("msub", {}, token("x"), token("i")), mark("¨")),
    node("munder", {}, node("mover", {}, token("a"), mark("^")), mark("―")),
    node("mover", {}, token("z"), mark("―")));
  const body = node("txBody");
  writeEquation(body, {root, fill:"#0D1821", size:2400});
  expect(body.getElementsByTagNameNS("*","acc")).toHaveLength(3);
  expect(body.getElementsByTagNameNS("*","bar")).toHaveLength(2);
  expect(latex(body.getElementsByTagNameNS("*","oMath")[0]))
    .toBe("\\vec{v}\\ddot{{x}_{i}}\\underline{\\hat{a}}\\overline{z}");
  const term = node("e", {}, Object.assign(node("t"), {textContent:"x"}));
  expect(latex(node("acc", {}, term))).toBe("\\hat{x}");
  expect(latex(node("bar", {}, term))).toBe("\\underline{x}");
  expect(latex(node("acc", {}, node("accPr", {}, node("chr", {"m:val":"\u0307"})), term))).toBe("\\dot{x}");
});

test("editable fractions, scripts and colored terms round-trip through native Office Math", () => {
  const token = (textContent: string) => Object.assign(node("mi"), { textContent });
  const body = node("txBody");
  const root = node("math", {},
    node("mfrac", {}, node("msubsup", {}, token("x"), token("i"), token("2")),
      node("mroot", {}, node("mrow", {}, token("a"), token("+"), token("b")), token("3"))),
    token("+"), node("mstyle", {mathcolor:"#B9314F"}, token("c")));
  writeEquation(body, { root, fill: "#0D1821", size: 3600 });
  const math = body.getElementsByTagNameNS("*","oMath")[0];
  expect(math.namespaceURI).toBe("http://schemas.openxmlformats.org/officeDocument/2006/math");
  const source = latex(math, { palette: new Palette(node("theme"),node("master")), fill: "#0D1821" });
  expect(source).toBe("\\frac{{x}_{i}^{2}}{\\sqrt[3]{a+b}}+{\\color{#B9314F}c}");
  const markup = mathML(source);
  for (const tag of ["mfrac", "mroot", "msubsup"]) expect(markup).toContain("<"+tag+">");
  expect(markup).toContain('mathcolor="#B9314F"');
});

import { Drawing } from "../src/api/import/drawing";
import { shapeLayers } from "../src/api/import/shapes";
import { tableCells } from "../src/api/import/table-grid";
import { writeEnds, writeShape } from "../src/api/import/write-shape";

test("master and layout shapes share neither animation targets nor placeholder text", async () => {
  const theme = node("theme"), master = node("master");
  const drawing = new Drawing(theme, master, node("layout"), new Palette(theme, master),
    {save:async path => ({src:path})}, new Map(), 1);
  const matrix = { a:1, b:0, c:0, d:1, transformPoint:(p:DOMPoint) => p } as DOMMatrix;
  const image = node("pic", {}, node("cNvPr", {id:"2"}), node("blipFill", {}, node("blip", {"r:embed":"rId1"})));
  const sample = node("sp", {}, node("cNvPr", {id:"3"}), node("ph"), node("spPr", {},
    node("solidFill", {}, node("srgbClr", {val:"111111"}))));
  const source = node("root", {}, node("spTree", {}, image, sample));
  for (const part of ["master","layout"]) {
    const layers = await drawing.inherit(part, source, new Map([["rId1",part+".png"]]), matrix);
    expect(layers.map(layer => layer.content)).toMatchObject([{kind:"image",src:part+".png"}]);
  }
  expect(drawing.targets.size).toBe(0);
  expect(new Set(drawing.identities.values()).size).toBe(2);
});

test("standalone raster edges align independently while rotated pictures keep their pivot", async () => {
  const theme = node("theme"), master = node("master");
  const drawing = new Drawing(theme, master, node("layout"), new Palette(theme, master),
    {save:async path => ({src:path})}, new Map([["rId1","plot.png"]]), 1);
  const matrix = { a:.1, b:0, c:0, d:.1, transformPoint:(p:DOMPoint) => ({x:p.x/10,y:p.y/10}) } as DOMMatrix;
  for (const rot of ["0", "900000"]) {
    const image = node("pic", {}, node("cNvPr", {id:"2"}), node("blipFill", {}, node("blip", {"r:embed":"rId1"})),
      node("spPr", {}, node("xfrm", {rot}, node("off",{x:"16",y:"22"}), node("ext",{cx:"518",cy:"334"}))));
    const [layer] = await drawing.layers(node("spTree", {}, image), matrix);
    if (rot === "0") expect(layer).toMatchObject({x:2,y:2,width:51,height:34});
    else {
      expect(layer.x).toBeCloseTo(1.6);
      expect(layer.height).toBeCloseTo(33.4);
    }
    const original = {...layer, parent:"slide"};
    expect(placement(drawing.spaces.get(layer.id)!, original, original)).toMatchObject({x:16,y:22,width:518,height:334});
  }
});

test("a reflected parent reverses child turns, arrow direction and local rotation edits", async () => {
  const theme = node("theme"), master = node("master");
  const drawing = new Drawing(theme, master, node("layout"), new Palette(theme, master),
    {save: async () => { throw Error("Unexpected image"); }}, new Map(), 1);
  const matrix = { a:1, b:0, c:0, d:-1,
    transformPoint: ({x, y}: DOMPoint) => ({ x, y:400-y }) } as DOMMatrix;
  for (const flipV of ["0", "true"]) {
    const transform = node("xfrm", {rot:"1200000", flipV},
      node("off", {x:"50", y:"100"}), node("ext", {cx:"200", cy:"100"}));
    const line = node("cxnSp", {}, node("cNvPr", {id:"3"}),
      node("spPr", {}, transform, node("ln", {}, node("tailEnd", {type:"triangle"}))));
    const [layer] = await drawing.layers(node("spTree", {}, line), matrix);
    expect(layer).toMatchObject({ x:50, y:200, rotation:-20, style:{endCap:"triangle"} });
    if (layer.content.kind !== "path") throw Error("expected path");
    expect(layer.content.nodes.map(p => p.y)).toEqual(flipV === "0" ? [1,0] : [0,1]);
    const before = {...layer, parent:"slide"};
    const local = placement(drawing.spaces.get(layer.id)!, before, {...before, y:220, rotation:-5});
    expect(local).toMatchObject({x:50, y:80, rotation:300000});
  }
});

test("a zero-alpha stroke retains its editable color and weight through a native rebuild", () => {
  const palette = new Palette(node("theme"), node("master"));
  const box = {x:0,y:0,width:200,height:100};
  for (const [stroke, weight] of [["#33333300",8], ["#00000000",8], ["#00000000",0]] as const) {
    const shape = node("sp", {}, node("spPr", {}, node("prstGeom", {prst:"rect"})));
    expect(writeShape(shape,{fill:"#3498DB",stroke,weight})).toBe(true);
    expect(shapeLayers(shape,box,palette,.5)[0].style).toMatchObject({stroke,strokeWidth:weight/2});
  }
});

test("editable sectors and rings keep their angles, winding and hole across native preset changes", () => {
  const palette = new Palette(node("theme"), node("master"));
  const box = {x:0,y:0,width:200,height:200};
  const geometry = node("prstGeom",{prst:"ellipse"});
  const transform = node("xfrm", {flipH:"1"});
  const shape = node("sp",{},node("spPr",{}, transform, geometry, node("solidFill",{},node("srgbClr",{val:"3E7CB1"}))));
  for (const [preset,start,sweep,ratio] of [
    ["pie",320,80,0], ["blockArc",15.25,-275.5,62.5], ["donut",0,360,99],
    ["blockArc",0,180,25], ["ellipse",0,360,0],
  ] as const) {
    const arc = {start,sweep,ratio};
    const plan = shapePlan({...box,parent:"s",content:{kind:"circle",arc}},1)!;
    expect(plan.preset).toBe(preset);
    expect(writeShape(shape,{arc:plan.change.arc})).toBe(true);
    expect(geometry.getAttribute("prst")).toBe(preset);
    expect(transform.hasAttribute("flipH")).toBe(false);
    const content = shapeLayers(shape,box,palette,1)[0].content;
    expect(content).toEqual(preset === "ellipse" ? {kind:"circle"} : {kind:"circle",arc});
  }
});

test("a mirrored DrawingML band uses the diameter for thickness and keeps unsupported arcs as paths", () => {
  const palette = new Palette(node("theme"),node("master"));
  const box = {x:0,y:0,width:200,height:200};
  const guide = node("gd",{name:"adj3",fmla:"val 7500"});
  const shape = node("sp",{},node("spPr",{},node("xfrm",{flipH:"1"}),
    node("prstGeom",{prst:"blockArc"},node("avLst",{},guide))));
  expect(shapeLayers(shape,box,palette,1)[0].content).toEqual({kind:"circle",arc:{start:0,sweep:-180,ratio:85}});
  guide.setAttribute("fmla","val 100");
  expect(shapeLayers(shape,box,palette,1)[0].content.kind).toBe("path");
});

test("Pictures retain their crop and paint when editing round rectangle corners", () => {
  const palette = new Palette(node("theme"), node("master"));
  const box = {x:0,y:0,width:200,height:100};
  const picture = {...box, content:{kind:"image" as const, src:"assets/p.png", crop:[.1,0,0,0] as [number,number,number,number]}};
  const guide = node("gd", {name:"adj", fmla:"val 20000"});
  const list = node("avLst", {}, node("gd", {name:"other", fmla:"val 1"}), guide);
  const geometry = node("prstGeom", {prst:"roundRect"}, list);
  const fill = node("solidFill", {}, node("srgbClr", {val:"A0EEC0"}));
  const line = node("ln", {w:"8"}, node("solidFill", {}, node("srgbClr", {val:"0D1821"})));
  const shape = node("pic", {}, node("spPr", {}, geometry, fill, line));
  for (const [value,radius] of [["val 20000",20],["val -1",0],["val 70000",50],["bad",16.667]] as const) {
    guide.setAttribute("fmla", value);
    const layer = shapeLayers(shape, box, palette, .5, picture)[0];
    expect(layer?.content).toEqual(picture.content);
    expect(layer?.style).toMatchObject({fill:"#A0EEC0",stroke:"#0D1821",strokeWidth:4});
    expect(layer?.style?.radius).toBeCloseTo(radius);
  }
  for (const cornerRatio of [.45,0,.15]) {
    expect(writeShape(shape,{cornerRatio})).toBe(true);
    expect(shapeLayers(shape, box, palette, .5, picture)[0]?.style?.radius ?? 0).toBeCloseTo(cornerRatio*100);
  }
});

test("custom geometry resolves adjustments, guides and arc angles in the shape coordinate space", () => {
  const geometry = node("custGeom", {},
    node("avLst", {}, node("gd", {name:"ratio", fmla:"val 25000"})),
    node("gdLst", {}, node("gd", {name:"radius", fmla:"*/ ss ratio 100000"}),
      node("gd", {name:"start", fmla:"+- hc radius 0"})),
    node("pathLst", {}, node("path", {},
      node("moveTo", {}, node("pt", {x:"start", y:"vc"})),
      node("arcTo", {wR:"radius", hR:"radius", stAng:"0", swAng:"cd4"}),
      node("lnTo", {}, node("pt", {x:"l", y:"b"})), node("close"))));
  const shape = node("sp", {}, node("spPr", {}, node("xfrm", {flipH:"1"}), geometry));
  const [layer] = shapeLayers(shape, {x:10,y:20,width:200,height:100}, new Palette(node("theme"), node("master")), .5);
  expect(layer.content).toMatchObject({kind:"path", closed:true, nodes:[
    {x:.375,y:.5}, {x:.5,y:.75}, {x:1,y:1},
  ]});
});

test("PowerPoint markers retain independent dimensions and clear an existing end", () => {
  const palette = new Palette(node("theme"), node("master"));
  const ln = node("ln", {w:"5"}, node("tailEnd", {type:"triangle"}));
  const line = node("cxnSp", {}, node("spPr", {}, ln));
  const box = {x:0, y:0, width:100, height:0};
  expect(shapeLayers(line, box, palette, 1)[0]?.style?.endCapSize).toEqual({width:"med", length:"med"});
  const ends = {startCap:"stealth", startCapSize:{width:"lg", length:"sm"},
    endCap:"dot", endCapSize:{width:"sm", length:"lg"}} as const;
  writeEnds(ln, ends);
  expect(shapeLayers(line, box, palette, 1)[0]?.style).toMatchObject(ends);
  writeEnds(ln, {...ends, endCap:"flat"});
  const updated = shapeLayers(line, box, palette, 1)[0]?.style;
  expect(updated?.endCap).toBe("flat");
  expect(updated?.endCapSize).toBeUndefined();
});

test("Office Math artwork retains the shape inset and only matches its original formula and fill", () => {
  const frame = { x: 20, y: 10, width: 100, height: 50 };
  const text = { x: 30, y: 15, width: 80, height: 40 };
  expect(artworkBox(frame, text, [-.1,0,.1,0])).toEqual({x:-.25,y:-.125,width:1.25,height:1.25});
  expect(artworkBox(frame, {...text,width:0}, [0,0,0,0])).toBeUndefined();
  expect(artworkBox(frame, text, [1,0,0,0])).toBeUndefined();
  expect(artworkBox(frame, text, [0,-100,0,0])).toBeUndefined();
  const stamp = artworkStamp("x^2", "#012345");
  expect(artworkStamp("x^2", "#012345")).toBe(stamp);
  expect(artworkStamp("x^3", "#012345")).not.toBe(stamp);
  expect(artworkStamp("x^2", "#012346")).not.toBe(stamp);
});

test("a label above an equation requires a clear row near the first baseline", () => {
  const data = new Uint8ClampedArray(10*40*4);
  const image = {data, width:10, height:40};
  for (let y=3; y<16; y++) data[4*(y*10+2)+3] = 255;
  expect(labelBoundary(image,16)).toBeUndefined();
  for (let y=21; y<36; y++) data[4*(y*10+8)+3] = 255;
  expect(labelBoundary(image,16)).toEqual({first:3,split:21});
  expect(labelBoundary(image,8)).toBeUndefined();
  for (let y=16; y<21; y++) data[4*y*10+3] = 1;
  expect(labelBoundary(image,16)).toBeUndefined();
});

test("a substituted inline label needs clear space before the tall delimiter", () => {
  const data = new Uint8ClampedArray(10*10*4);
  const image = { data, width: 10, height: 10 };
  for (const pixel of [51,52,54,55]) data[pixel*4+3] = 255;
  expect(labelBoundary(image)).toBeUndefined();
  for (const pixel of [57,58,9]) data[pixel*4+3] = 255;
  expect(labelBoundary(image)).toEqual({first:1, split:7});
  for (const pixel of [53,56]) data[pixel*4+3] = 1;
  expect(labelBoundary(image)).toBeUndefined();
});

import { primePlacement } from "../src/api/import/math-prime";

test("a shortened prime gains room without moving the heading or clipping its neighbors", () => {
  const width = 48, height = 32;
  const data = new Uint8ClampedArray(width*height*4);
  const pixels = {width,height,data} as ImageData;
  const ink = (x:number, y:number) => data.set([10,35,70,255], 4*(width*y+x));
  for (let x=0; x<width; x++) ink(x,2);
  for (let y=10; y<24; y++) {
    ink(6,y);
    ink(43,y);
  }
  for (let y=10; y<15; y++) ink(13,y);
  ink(12,11);
  for (const [align,left,right] of [["left",0,3],["center",2,1],["right",3,0]] as const) {
    const plan = primePlacement(pixels,1,3,20,8,align,5);
    expect(plan).toMatchObject({left,right,baseline:24});
    expect(Array.from(plan!.color)).toEqual([10,35,70,255]);
  }
  expect(primePlacement(pixels,1,3,20,0,"left",5)).toBeUndefined();
  expect(primePlacement(pixels,1,4,20,8,"left",5)).toBeUndefined();
  expect(primePlacement(pixels,1,3,20,8,"left",7)).toBeUndefined();
  ink(13,21);
  expect(primePlacement(pixels,1,3,20,8,"left",5)).toBeUndefined();
});

test("a subscript can sit beside the preceding glyph if their strokes are separated", () => {
  const width = 32, height = 28;
  const data = new Uint8ClampedArray(width*height*4);
  const pixels = {width,height,data} as ImageData;
  const ink = (x:number, y:number) => data[4*(y*width+x)+3] = 255;
  for (let y=0; y<9; y++) ink(5,y);
  for (let y=10; y<24; y++) ink(6,y);
  for (let y=10; y<15; y++) ink(11,y);
  expect(primePlacement(pixels,2,3,20,0,"left",5)).toMatchObject({baseline:24,right:4});
  ink(5,9); // Diagonal contact makes the boundary ambiguous.
  expect(primePlacement(pixels,2,3,20,0,"left",5)).toBeUndefined();
});

test("a trailing math label requires one isolated matching delimiter and preserves the formula", () => {
  const data = new Uint8ClampedArray(24*16*4);
  const image = { data, width:24, height:16 };
  for (const x of [1, 10, 21]) {
    for (let y=3; y<13; y++) data[4*(24*y+x)+3] = 255;
  }
  data[4*(24*6+5)+3] = 255;
  expect(labelBoundary(image, undefined, true)).toEqual({ first:1, split:11, middle:8, labelStart:21, end:22 });
  for (let y=3; y<13; y++) data[4*(24*y+15)+3] = 255;
  expect(labelBoundary(image, undefined, true)).toBeUndefined();
  for (let x=10; x<21; x++) data[4*(24*6+x)+3] = 1;
  expect(labelBoundary(image, undefined, true)).toBeUndefined();
});

test("PowerPoint reveal directions and preset metadata survive native rebuilds", () => {
  const cases: [string, string, number, number][] = [
    ["blindsHorizontal", "blinds(horizontal)", 3, 5], ["blindsVertical", "blinds(vertical)", 3, 10],
    ["dissolve", "dissolve", 9, 0],
    ["plusIn", "plus(in)", 13, 16],
    ["plusOut", "plus(out)", 13, 32],
    ["randomBarsHorizontal", "randombar(horizontal)", 14, 10],
    ["randomBarsVertical", "randombar(vertical)", 14, 5],
    ["wedge", "wedge", 20, 0],
    ["stripsUpRight", "strips(upRight)", 18, 3],
    ["stripsUpLeft", "strips(upLeft)", 18, 9],
    ["stripsDownLeft", "strips(downLeft)", 18, 12],
    ["stripsDownRight", "strips(downRight)", 18, 6],
    ["wheel1", "wheel(1)", 21, 1],
    ["wheel2", "wheel(2)", 21, 2],
    ["wheel3", "wheel(3)", 21, 3],
    ["wheel4", "wheel(4)", 21, 4],
    ["wheel8", "wheel(8)", 21, 8],
    ["checkerAcross", "checkerboard(across)", 5, 10], ["checkerDown", "checkerboard(down)", 5, 5],
    ["splitVerticalIn", "barn(inVertical)", 16, 21], ["splitVerticalOut", "barn(outVertical)", 16, 37],
    ["splitHorizontalIn", "barn(inHorizontal)", 16, 26], ["splitHorizontalOut", "barn(outHorizontal)", 16, 42],
    ["boxIn", "box(in)", 4, 16], ["boxOut", "box(out)", 4, 32],
    ["circleIn", "circle(in)", 6, 16], ["circleOut", "circle(out)", 6, 32],
    ["diamondIn", "diamond(in)", 8, 16], ["diamondOut", "diamond(out)", 8, 32],
  ];
  for (const [name, filter, preset, subtype] of cases) {
    const steps = [true, false].map(show => ({
      automatic: false, delay: 0, effects: [{ target: "9", period: 750, show, filter }],
    }));
    const xml = node("sld");
    writeBuilds(xml, steps, new Map([["9", 9]]));
    const clocks = Array.from(xml.getElementsByTagNameNS("*","cTn")).filter(el => el.hasAttribute("presetID"));
    expect(clocks.map(el => [el.getAttribute("presetID"), el.getAttribute("presetSubtype")]))
      .toEqual(steps.map(() => [String(preset), String(subtype)]));
    const data = structuredClone(emptyAnimation);
    builds(data, page("s", ["9"]), xml);
    const [start, end] = data.sequences.s.map(f => data.transitions[f.id].changes["9"]);
    expect([start.appear, end.disappear]).toEqual([name, name]);
    expect(nativeBuilds(data, "s")).toEqual(steps);
  }
});

import { flightPresets, movementPresets, zoomPresets } from "../src/api/import/powerpoint-motion";
import { flightEdges, effectGroups, flightOffset } from "../src/api/cels/flight";

test("Fly In and Fly Out use slide edges and native coordinate expressions in all eight directions", () => {
  const slide = {x:-2300, y:170, width:1920, height:1080};
  const object = {x:-1900, y:410, width:500, height:200};
  const cases: [string, number, number, number][] = [
    ["flyLeft",8,-900,0], ["flyRight",2,1520,0], ["flyTop",1,0,-440], ["flyBottom",4,0,840],
    ["flyTopLeft",9,-900,-440], ["flyTopRight",3,1520,-440],
    ["flyBottomLeft",12,-900,840], ["flyBottomRight",6,1520,840],
  ];
  for (const [name, flight, x, y] of cases) {
    expect(flightOffset(flightEdges[name], slide, object)).toEqual({x,y});
    const steps = [true,false,true].map(show => ({
      automatic:false, delay:0, effects:[{target:"9", period:1000, show, flight}],
    }));
    const root = node("sld");
    writeBuilds(root, steps, new Map([["9", 9]]));
    const tracks = Array.from(root.getElementsByTagNameNS("*","anim"));
    expect(tracks).toHaveLength(6);
    const values = tracks.map(track => Array.from(track.getElementsByTagNameNS("*","strVal"), v => v.getAttribute("val")));
    const awayX = x < 0 ? "0-ppt_w/2" : x > 0 ? "1+ppt_w/2" : "ppt_x";
    const awayY = y < 0 ? "0-ppt_h/2" : y > 0 ? "1+ppt_h/2" : "ppt_y";
    expect(values.slice(0,4)).toEqual([
      [awayX.replace("ppt","#ppt"),"#ppt_x"], [awayY.replace("ppt","#ppt"),"#ppt_y"],
      ["ppt_x",awayX], ["ppt_y",awayY],
    ]);
    const data = structuredClone(emptyAnimation);
    builds(data, page("s", ["9"]), root);
    const [a,b,c] = data.sequences.s.map(f => data.transitions[f.id].changes["9"]);
    expect([a.appear,b.disappear,c.appear]).toEqual([name,name,name]);
    expect(data.transitions.s.changes["9"].show).toBe(false);
    expect(nativeBuilds(data, "s")).toEqual(steps);
  }
});

test.each([
  {flight:2}, {filter:"wipe(left)"}, {filter:"blinds(horizontal)"}, {filter:"wheel(4)"}, {filter:"box(out)"},
  {filter:"wipe(right)", show:false},
])("a group shares bounds and a single native target for %j", motion => {
  const data = structuredClone(emptyAnimation);
  const source = page("s", ["a","b"]);
  const items = source.sheet.items;
  items[1].x = 400;
  items.forEach(item => item.groups = ["parent","g"]);
  const root = node("sld");
  writeBuilds(root, [{automatic:false, delay:0, effects:[{target:"group", show:true, ...motion, period:1000}]}],
    new Map([["group", 7]]));
  source.drawing.targets.set("7", items);
  builds(data, source, root);
  const changes = data.transitions[data.sequences.s[0].id].changes;
  const other = {...items[0], id:"other", groups:["parent"]};
  const members = [...items,other];
  const targets = effectGroups(members, changes, "flight");
  expect(targets.get("a")).toEqual({id:"g", x:0, y:0, width:500, height:40});
  expect(targets.get("a")).toBe(targets.get("b"));
  expect(targets.has("other")).toBe(false);
  const steps = nativeBuilds(data, "s", [{id:"s",x:0,y:0,width:1920,height:1080}, ...members])!;
  for (const grouped of [true,false]) {
    const ids = new Map([["a",2],["b",3]]);
    if (grouped) ids.set("g",1);
    const rebuilt = node("sld");
    writeBuilds(rebuilt, steps, ids);
    const shapes = Array.from(rebuilt.getElementsByTagNameNS("*","spTgt"), shape => shape.getAttribute("spid"));
    expect([...new Set(shapes)]).toEqual(grouped ? ["1"] : ["2","3"]);
    if (motion.filter) {
      const masks = Array.from(rebuilt.getElementsByTagNameNS("*","animEffect"), el => el.getAttribute("filter"));
      expect(masks).toEqual(Array(grouped ? 1 : 2).fill(motion.filter));
    } else expect(shapes.length).toBe(grouped ? 3 : 6);
  }
  changes.b.timing = {ease:"linear",duration:.7};
  expect(effectGroups(members, changes, "flight").size).toBe(0);
});

test("background and paragraph effects stay independent across native PPTX builds", () => {
  const slide = page("s", ["back", "label"]);
  slide.sheet.items[1].content = {kind:"text", text:"One\nTwo\nThree"};
  slide.drawing.targets.set("2", slide.sheet.items);
  const bg = node("cTn", {id:"99",presetClass:"entr",presetID:"2",presetSubtype:"2",nodeType:"clickEffect"},
    node("cBhvr",{},node("cTn",{dur:"1000"}),node("spTgt",{spid:"2"},node("bg"))));
  const xml = node("sld", {}, bg);
  const steps = [
    {target:"label",show:true,paragraph:0,period:500,flight:4},
    {target:"label",show:true,paragraph:1,period:500,filter:"wipe(left)"},
    {target:"label",show:true,paragraph:2,period:500,filter:"fade"},
    {target:"label",show:false,paragraph:1,period:500,flight:1},
  ].map(effect => ({automatic:false, delay:0, effects:[effect]}));
  writeBuilds(xml, steps, new Map([["label",2]]));
  const data = structuredClone(emptyAnimation);
  const addresses = builds(data,slide,xml);
  const frames = data.sequences.s;
  expect(addresses[frames[0].id][0].targets).toEqual(["back"]);
  expect(data.transitions.s.changes.label).toEqual({paragraphs:[0,0,0]});
  const changes = frames.map(f => data.transitions[f.id].changes);
  expect(changes[0].label).toBeUndefined();
  expect(changes[0].back.appear).toBe("flyRight");
  expect(changes[1].label).toMatchObject({paragraphs:[1,0,0],appear:"flyBottom"});
  expect(changes[2].label).toMatchObject({paragraphs:[1,1,0],appear:"wipe"});
  expect(changes[3].label).toMatchObject({paragraphs:[1,1,1],appear:"fade"});
  expect(changes[4].label).toMatchObject({paragraphs:[1,0,1],disappear:"flyTop"});
  expect(nativeBuilds(data,"s")?.slice(1)).toEqual(steps);
  for (const track of ["anim", "animEffect", "set"]) {
    for (const el of xml.getElementsByTagNameNS("*",track)) {
      expect(el.getElementsByTagNameNS("*","pRg")).toHaveLength(1);
    }
  }
});

test("Zoom retains native direction, scale and origin tracks through an editable PPTX rebuild", () => {
  const sheet = {x:100,y:50,width:1000,height:500};
  const box = {x:150,y:100,width:100,height:50};
  const variants = [
    ["scale",16,32,0], ["zoomLarge",32,16,4], ["zoomSmaller",272,288,2/3],
    ["zoomLarger",288,272,4/3], ["zoomCenter",528,544,0], ["zoomBottom",36,20,8], ["zoomFade",16,32,0],
  ] as const;
  for (const [zoom, enter, exit, factor] of variants) {
    const steps = [true,false].map(show => ({
      automatic:false, delay:0, effects:[{target:"9", period:1000, show, zoom}],
    }));
    const root = node("sld");
    writeBuilds(root, steps, new Map([["9",9]]));
    const effects = [...root.getElementsByTagNameNS("*","cTn")].filter(n => n.hasAttribute("presetID"));
    expect(effects.map(n => Number(n.getAttribute("presetSubtype")))).toEqual([enter,exit]);
    expect(effects.map(n => n.getAttribute("presetID"))).toEqual(zoom === "zoomFade" ? ["53","53"] : ["23","23"]);
    expect(root.getElementsByTagNameNS("*","animEffect")).toHaveLength(zoom === "zoomFade" ? 2 : 0);
    const axes = effects.map(n => [...n.getElementsByTagNameNS("*","anim")].map(track =>
      track.getElementsByTagNameNS("*","attrName")[0].textContent));
    const size = ["ppt_w","ppt_h"], centered = [...size,"ppt_x","ppt_y"];
    expect(axes).toEqual(zoom === "zoomBottom" ? [centered,[...size,"ppt_y"]] :
      zoom === "zoomCenter" ? [centered,centered] : [size,size]);
    const data = structuredClone(emptyAnimation);
    builds(data, page("s", ["9"]), root);
    expect(nativeBuilds(data,"s")).toEqual(steps);
    expect(zoomPose(zoom,box,sheet,.5,false).scale).toBeCloseTo((1+factor)/2);
  }
  expect(zoomPose("zoomCenter",box,sheet,.5,false)).toEqual({x:400,y:212.5,scale:.5});
  expect(zoomPose("zoomBottom",box,sheet,0,false).x).toBe(600);
  expect(zoomPose("zoomBottom",box,sheet,0,true).x).toBe(200);
  expect(zoomPose("zoomBottom",sheet,sheet,0,false).scale).toBeCloseTo(2);
});

test("Grow/Shrink accumulates around the group center and exports a single target per click", () => {
  const slide = page("s", ["left","right"]);
  const members = slide.sheet.items;
  for (const item of members) item.groups = ["pair"];
  members[1].x = 300;
  slide.drawing.targets.set("7", members);
  const xml = node("timing", {}, ...[[150000,100000],[75000,60000]].map(([x,y]) =>
    node("cTn", {nodeType:"clickEffect",presetClass:"emph",presetID:"6"},
      node("animScale",{},node("cBhvr",{},node("cTn",{dur:"1000"}),node("spTgt",{spid:"7"})),
        node("by",{x:String(x),y:String(y)})))));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,xml);
  const [a,b] = data.sequences.s.map(frame => data.transitions[frame.id].changes);
  expect(a.left).toMatchObject({x:-100,y:0,width:150,height:40,stretch:[1.5,1]});
  expect(a.right.x).toBe(350);
  expect(b.left).toMatchObject({x:-25,y:8,width:112.5,height:24,stretch:[1.125,.6]});
  expect(b.right.x).toBe(312.5);
  const initial = [{id:"s",x:1500,y:90,width:1920,height:1080}, ...members.map(m => ({...m,x:m.x+1500,y:m.y+90}))];
  const result = nativeBuilds(data,"s",initial)!;
  const root = node("sld");
  writeBuilds(root,result,new Map([["pair",7],["left",8],["right",9]]));
  const targets = [...root.getElementsByTagNameNS("*","spTgt")];
  expect(targets.map(t => t.getAttribute("spid"))).toEqual(["7","7"]);
  const copy = structuredClone(emptyAnimation);
  builds(copy,slide,root);
  expect(copy.sequences.s.map(f => copy.transitions[f.id].changes)).toEqual([a,b]);
  b.right.x = 420;
  expect(nativeBuilds(data,"s",initial)).toBeUndefined();
});

test("a shared opacity can accompany opposite flights and distinct hues can travel together", () => {
  const members = page("s", ["a","b"]).sheet.items;
  for (const item of members) item.groups = ["pair"];
  const timing = { ease:"linear", duration:1, temporaryOpacity:.5 };
  const changes = {
    a:{ show:true, appear:"flyLeft", timing },
    b:{ show:true, appear:"flyRight", timing:{temporaryOpacity:.5, duration:1, ease:"linear"} },
  };
  expect(effectGroups(members, changes, "flight").size).toBe(0);
  expect(effectGroups(members, changes, "emphasis").size).toBe(2);
  const split = {
    a:{ show:true, appear:"flyLeft", timing:{ease:"linear", hue:120} },
    b:{ show:true, appear:"flyLeft", timing:{ease:"linear", hue:-120} },
  };
  expect(effectGroups(members, split, "flight").size).toBe(2);
  expect(effectGroups(members, split, "emphasis").size).toBe(0);
});

test("group emphasis and movement survive together without repeating either per member", () => {
  const slide = page("s", ["a","b"]);
  const members = slide.sheet.items;
  members[1].x = 300;
  for (const item of members) item.groups = ["pair"];
  slide.drawing.targets.set("7", members);
  const initial = [{id:"s",x:0,y:0,width:1920,height:1080}, ...members];
  for (const move of [{show:true,flight:2}, {grow:[1.5,1] as [number,number]}]) {
    for (const emphasis of [{hue:120}, {temporaryOpacity:.5}, {blinks:5,period:200}]) {
      const xml = node("sld");
      const effects = [move, emphasis].map(effect => ({target:"pair", period:1000, ...effect}));
      const ids = new Map([["pair",7],["a",8],["b",9]]);
      writeBuilds(xml, [{automatic:false,delay:0,effects}], ids);
      const data = structuredClone(emptyAnimation);
      builds(data,slide,xml);
      const plan = nativeBuilds(data,"s",initial)!;
      const output = node("sld");
      writeBuilds(output,plan,ids);
      const clocks = Array.from(output.getElementsByTagNameNS("*","cTn")).filter(n => n.hasAttribute("nodeType"));
      expect(clocks.map(n => n.getAttribute("nodeType")).filter(t => t?.endsWith("Effect"))).toEqual(["clickEffect","withEffect"]);
      expect(new Set(Array.from(output.getElementsByTagNameNS("*","spTgt"), t => t.getAttribute("spid")))).toEqual(new Set(["7"]));
      const restored = structuredClone(emptyAnimation);
      builds(restored,slide,output);
      expect(restored.sequences.s).toHaveLength(1);
      expect(restored.transitions[restored.sequences.s[0].id].changes).toEqual(data.transitions[data.sequences.s[0].id].changes);
    }
  }
});

test.each([false, true])("motion and emphasis share one click in either order (distinct easing %s)", separate => {
  const slide = page("s", ["9"]);
  Object.assign(slide.sheet, { width: 1000, height: 500 });
  const initial = [{ ...slide.sheet, x: 0, y: 0 }, ...slide.sheet.items];
  const motion = { target: "9", path: "M 0 0 L 0.1 0.2 E", period: 1000, ...(separate && { ramp: [.25, .5] as [number, number] }) };
  for (const effect of [{ hue: 120 }, { temporaryOpacity: .5 }, { blinks: 5, period: 200 }]) {
    const marker = { target: "9", period: 1000, ...effect };
    for (const effects of [[motion, marker], [marker, motion]]) {
      const xml = node("sld");
      writeBuilds(xml, [{ delay: 0, automatic: false, effects }], new Map([["9", 9]]));
      const data = structuredClone(emptyAnimation);
      const addresses = { s: { part: "one", shape: "", effects: builds(data, slide, xml) } };
      const edited = structuredClone(data);
      const change = edited.transitions[data.sequences.s[0].id].changes["9"];
      const timing = separate ? change.emphasisTiming! : change.timing!;
      expect(timing).toMatchObject({ease:"linear",duration:1});
      expect(linkProgress(timing,.25,1)).toBeCloseTo(.25);
      expect(linkProgress(change.timing,.25,1)).toBeCloseTo(separate ? .2 : .25);
      timing.duration = 2;
      if (timing.hue !== undefined) timing.hue = -92;
      if (timing.temporaryOpacity !== undefined) timing.temporaryOpacity = 0;
      if (timing.blinks) timing.blinks = 8;
      const revisions = timingEdits(data, edited, addresses)!.get("one")!;
      expect(revisions.effects.size).toBe(separate ? 1 : 2);
      expect(writeTiming(xml, revisions)).toBe(true);
      const restored = structuredClone(emptyAnimation);
      builds(restored, slide, xml);
      expect(restored.transitions[restored.sequences.s[0].id].changes).toEqual(edited.transitions[data.sequences.s[0].id].changes);
      const commands = Array.from(xml.getElementsByTagNameNS("*", "cBhvr"));
      for (const command of commands) {
        const name = command.getElementsByTagNameNS("*", "attrName")[0]?.textContent;
        const duration = command.getElementsByTagNameNS("*", "cTn")[0].getAttribute("dur");
        expect(duration).toBe(name === "style.visibility" ? "250" : separate && name === "ppt_x" ? "1000" : "2000");
      }
      const output = nativeBuilds(data, "s", initial);
      expect(output).toHaveLength(1);
      expect(output?.[0].effects).toHaveLength(2);
      expect(output?.[0].effects[0]).toMatchObject(marker);
      expect(output?.[0].effects[1]).toEqual(motion);
    }
  }
});

test("an editable opacity preset retimes both native commands and retains its repeat and reversal", () => {
  const slide = page("s", ["9"]);
  const xml = node("sld");
  const marker = { target: "9", period: 250, temporaryOpacity: .5, cycles: 2, autoReverse: true };
  writeBuilds(xml, [{ automatic: false, delay: 0, effects: [marker] }], new Map([["9", 9]]));
  const data = structuredClone(emptyAnimation);
  const effects = builds(data, slide, xml);
  const next = structuredClone(data);
  const timing = next.transitions[next.sequences.s[0].id].changes["9"].timing!;
  expect(timing).toMatchObject({ duration: 1, cycles: 2, autoReverse: true });
  timing.duration = 2;
  timing.temporaryOpacity = .25;
  const edits = timingEdits(data, next, { s: { part: "slide", shape: "", effects } })!.get("slide")!;
  expect(writeTiming(xml, edits)).toBe(true);
  expect(xml.getElementsByTagNameNS("*", "animEffect")[0].getAttribute("prLst")).toBe("opacity: 0.25");
  const reopened = structuredClone(emptyAnimation);
  builds(reopened, slide, xml);
  expect(nativeBuilds(reopened, "s")![0].effects).toEqual([{ ...marker, period: 500, temporaryOpacity: .25 }]);

  const commands = Array.from(xml.getElementsByTagNameNS("*", "cBhvr"), b => b.getElementsByTagNameNS("*", "cTn")[0]);
  commands[1].setAttribute("dur", "800");
  expect(writeTiming(xml, edits)).toBe(false);
  expect(commands.map(c => c.getAttribute("dur"))).toEqual(["500", "800"]);
  commands[1].setAttribute("dur", "500");
  commands[1].append(node("stCondLst", {}, node("cond", { delay: "200" })));
  expect(writeTiming(xml, edits)).toBe(false);
});

test("a motion path keeps its original reference after consecutive growth clicks", () => {
  const slide = page("s", ["9"]);
  Object.assign(slide.sheet,{width:1000,height:500});
  const steps = [
    {target:"9",grow:[1.5,1.5] as [number,number],period:1000},
    {target:"9",grow:[1.5,1.5] as [number,number],period:1000},
    {target:"9",path:"M 0 0 L 0.1 0.2 E",period:1000},
    {target:"9",grow:[2,2] as [number,number],period:1000},
  ].map(effect => ({delay:0,automatic:false,effects:[effect]}));
  const xml = node("sld");
  writeBuilds(xml,steps,new Map([["9",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,xml);
  const [a,b,c,d] = data.sequences.s.map(frame => data.transitions[frame.id].changes["9"]);
  expect(a).toMatchObject({x:-25,y:-10,width:150,height:60});
  expect(b).toMatchObject({x:-62.5,y:-25,width:225,height:90});
  expect(c).toMatchObject({x:37.5,y:75});
  expect(d).toMatchObject({x:-75,y:30,width:450,height:180});
  const initial = [{...slide.sheet,x:0,y:0},...slide.sheet.items];
  expect(nativeBuilds(data,"s",initial)).toEqual(steps);
});

test("exporting a growth build as an individual slide keeps text and paint scaled once", () => {
  const box = { x:10, y:20, width:400, height:200, parent:"slide", stretch:[2,2] as [number,number] };
  const label = shapePlan({...box, content:{kind:"text",text:"Example"},
    style:{...defaultCircle,typography:defaultType}}, .01);
  expect(label?.change.lettering?.scale).toBe(.005);
  const rect = shapePlan({...box,content:{kind:"rectangle"},style:{...defaultCircle,strokeWidth:3,radius:20}}, .01);
  expect(rect).toMatchObject({radius:.2,change:{weight:600,box:{width:40000,height:20000}}});
});

test("repeating entrances and exits preserve the length of each pass through timing edits", () => {
  const root = node("sld"), slide = page("s", ["9"]);
  const steps = [
    {target:"9", show:true, filter:"fade", period:250, cycles:2, autoReverse:true},
    {target:"9", show:true, flight:8, period:300, cycles:3},
    {target:"9", show:false, filter:"wipe(left)", period:200, cycles:2, autoReverse:true},
  ].map(effect => ({automatic:false, delay:0, effects:[effect]}));
  writeBuilds(root, steps, new Map([["9",9]]));
  const original = structuredClone(emptyAnimation);
  const effects = builds(original, slide, root);
  const frames = original.sequences.s.map(frame => original.transitions[frame.id]);
  expect(frames.map(playbackDuration)).toEqual([1,.9,.8]);
  expect(nativeBuilds(original, "s")).toEqual(steps);
  const timing = frames[0].changes["9"].timing;
  expect([0,.125,.25,.375,.5,.75,1].map(p => linkProgress(timing,p,1))).toEqual([0,.5,1,.5,0,1,0]);

  const edited = structuredClone(original);
  edited.transitions[original.sequences.s[0].id].changes["9"].timing = {ease:"linear",duration:1.2,cycles:3};
  const edits = timingEdits(original, edited, {s:{part:"slide",shape:"",effects}})!;
  expect(writeTiming(root, edits.get("slide")!)).toBe(true);
  const reopened = structuredClone(emptyAnimation);
  builds(reopened, slide, root);
  expect(nativeBuilds(reopened,"s")![0].effects).toEqual([
    {target:"9", show:true, filter:"fade", period:400, cycles:3},
  ]);
});

test("character-targeted builds leave neighboring labels and the shape background visible", () => {
  const root = node("sld"), slide = page("s", ["9","box"]);
  const [label, box] = slide.sheet.items;
  slide.drawing.targets.set("9", [box, label]);
  label.content = {kind:"text",text:"One\n\tTwo\nThree\nFour"};
  slide.drawing.textPositions.set("9", { rows:[0,1,2,3,4], replacements:[{at:4,length:0,size:1}] });
  writeBuilds(root, [{show:true},{show:false},{show:true,paragraph:1}].map(effect => ({
    delay:0,automatic:false,effects:[{target:"9",period:500,filter:"fade",...effect}],
  })), new Map([["9",9]]));
  const clicks = Array.from(root.getElementsByTagNameNS("*","cTn")).filter(n => n.getAttribute("nodeType") === "clickEffect");
  for (const [index, end] of ["8", "13"].entries()) {
    for (const target of clicks[index].getElementsByTagNameNS("*","spTgt")) {
      target.append(node("txEl",{},node("charRg",{st:"4",end})));
    }
  }
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const changes = ["s", ...data.sequences.s.map(f => f.id)].map(id => data.transitions[id].changes);
  expect(changes.map(c => c["9"].paragraphs)).toEqual([[1,0,1,1],[1,1,1,1],[1,0,0,1],[1,1,0,1]]);
  expect(changes.every(c => !c.box && c["9"].show === undefined)).toBe(true);
});

test.each([[1,1,"1111"],[1,2,"1011"],[1,3,"1001"],[3,4,"1110"],[0,4,"0000"]] as const)(
  "a character fade starts at %i and stops before %i", (st,end,expected) => {
    const slide = page("s",["label"]);
    slide.sheet.items[0].content = {kind:"text",text:"MMMM"};
    const data = structuredClone(emptyAnimation);
    builds(data,slide,node("timing",{},node("cTn",{nodeType:"clickEffect",presetClass:"entr",presetID:"10"},
      node("animEffect",{filter:"fade"},node("cBhvr",{},node("cTn",{dur:"400"}),
        node("spTgt",{spid:"label"},node("txEl",{},node("charRg",{st:String(st),end:String(end)}))))))));
    const initial = data.transitions.s?.changes.label;
    const runs = initial?.style?.typography?.runs ?? [];
    expect(Array.from("MMMM",(_,i) => {
      const run = runs.find(r => r.start <= i && r.end > i);
      return initial?.paragraphs?.[0] === 0 || run?.fill?.endsWith("00") ? "0" : "1";
    }).join("")).toBe(expected);
    if (st === end) expect(data.transitions[data.sequences.s[0].id].changes.label).toBeUndefined();
  });

test("a partial entrance restores original ink without revealing later words", () => {
  const root = node("sld"), slide = page("s", ["9"]);
  const label = slide.sheet.items[0];
  label.content = {kind:"text",text:"A red fox"};
  label.style = { ...defaultCircle, fill:"#000000", strokeWidth:0, typography:{...defaultType, runs:[
    {start:2,end:5,fill:"#FF000080",bold:true,stroke:"#110000",strokeWidth:2},
  ]}};
  writeBuilds(root, [true,true,false].map(show => ({
    delay:0,automatic:false,effects:[{target:"9",period:500,flight:show ? 2 : 1,show}],
  })), new Map([["9",9]]));
  const clicks = Array.from(root.getElementsByTagNameNS("*","cTn")).filter(n => n.getAttribute("nodeType") === "clickEffect");
  for (const [index, st] of [2,6].entries()) {
    for (const target of clicks[index].getElementsByTagNameNS("*","spTgt")) {
      target.append(node("txEl",{},node("charRg",{st:String(st),end:String(st+3)})));
    }
  }
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const changes = ["s", ...data.sequences.s.map(f => f.id)].map(id => data.transitions[id].changes["9"]);
  expect(changes.every(c => !c.paragraphs && c.show === undefined)).toBe(true);
  expect(changes[1].timing?.rgb).toBe(true);
  expect(changes[1].appear).toBe("flyRight");
  expect(changes[3].disappear).toBe("flyTop");
  const runs = changes.map(c => (c.style as typeof label.style)!.typography!.runs!);
  expect(runs[0][1]).toMatchObject({bold:true,fill:"#FF000000",stroke:"#11000000"});
  expect(runs[1][1]).toMatchObject({bold:true,fill:"#FF000080",stroke:"#110000"});
  expect(runs[1].at(-1)).toMatchObject({start:6,end:9,fill:"#00000000"});
  expect(runs[2].at(-1)).toMatchObject({end:9,fill:"#000000"});
  expect(runs[3].every(r => r.fill?.endsWith("00"))).toBe(true);
});

test("reversed inline exits leave the previous mask intact when the ink changes", () => {
  const layer = page("s", ["9"]).sheet.items[0];
  layer.content = {kind:"text",text:"abcd"};
  const data = structuredClone(emptyAnimation);
  data.sequences.s = ["hide","paint"].map(id => ({id,name:"",automatic:false,delay:0}));
  data.transitions.hide = {duration:1,changes:{"9":{timing:{ease:"linear",autoReverse:true}}},connect:[],disconnect:[],morphs:[]};
  data.transitions.paint = {duration:1,changes:{"9":{style:{fill:"#123456"}}},connect:[],disconnect:[],morphs:[]};
  applyTextVisibility(data, "s", layer, [
    {frame:"hide",from:0,to:2,show:false}, {frame:"paint",from:1,to:3,show:true},
  ]);
  expect(data.transitions.paint.changes["9"].style).toMatchObject({
    typography:{runs:[{start:0,end:4,fill:"#123456"}]},
  });
});

test("whole text exits allow later paragraph entrances and whole entrances restore hidden rows", () => {
  const root = node("sld"), slide = page("s", ["9"]);
  slide.sheet.items[0].content = {kind:"text",text:"One\nTwo\ncontinued\nThree"};
  slide.drawing.textPositions.set("9", { rows:[0,1,3,4], replacements:[] });
  const steps = [{show:false}, {show:true,paragraph:1}, {show:true}, {show:false,paragraph:0},
    {show:false,autoReverse:true}, {show:true,paragraph:0}];
  writeBuilds(root, steps.map(effect => ({automatic:false,delay:0,effects:[
    {target:"9",period:500,filter:"fade",...effect},
  ]})), new Map([["9",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data, slide, root);
  const changes = ["s", ...data.sequences.s.map(f => f.id)].map(id => data.transitions[id].changes["9"]);
  expect(changes.map(change => change.paragraphs)).toEqual([
    [1,1,1,1], [0,0,0,0], [0,1,1,0], [1,1,1,1], [0,1,1,1], [0,0,0,0], [1,1,1,1],
  ]);
  expect(changes.every(change => change.show === undefined)).toBe(true);
});

test("a whole entrance following paragraph exits leaves the label visible before the first click", () => {
  const root = node("sld"), slide = page("s", ["9"]);
  slide.sheet.items[0].content = {kind:"text",text:"One\nTwo"};
  writeBuilds(root, [{show:false,paragraph:0},{show:true}].map(effect => ({
    delay:0,automatic:false,effects:[{target:"9",period:500,filter:"fade",...effect}],
  })), new Map([["9",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  expect(data.transitions.s.changes["9"]).toEqual({paragraphs:[1,0]});
  const [exit,enter] = data.sequences.s.map(f => data.transitions[f.id].changes["9"]);
  expect(exit.paragraphs).toEqual([0,0]);
  expect(enter.paragraphs).toEqual([1,1]);
});

test("a reversing paragraph reveal returns to its previous state before the next click", () => {
  const root = node("sld"), slide = page("s", ["9"]);
  slide.sheet.items[0].content = {kind:"text",text:"One\nTwo"};
  const steps = [0,1,0].map((paragraph,i) => ({delay:0,automatic:false,effects:[
    {target:"9",paragraph,show:true,filter:"fade",period:250,cycles:2,...(i === 0 && {autoReverse:true})},
  ]}));
  writeBuilds(root,steps,new Map([["9",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  expect(data.sequences.s.map(({id}) => data.transitions[id].changes["9"].paragraphs)).toEqual([[1,0],[0,1],[1,1]]);
  expect(nativeBuilds(data,"s")).toEqual(steps);
});

test("PowerPoint repeat and auto-reverse preserve single-leg durations and signed turns", () => {
  const xml = node("sld");
  const steps = [
    {target:"9",period:500,spin:5400000,autoReverse:true},
    {target:"9",period:500,spin:5400000,cycles:2},
    {target:"9",period:250,spin:-10800000,autoReverse:true,cycles:2},
    {target:"9",period:1000,spin:2700000},
  ].map(effect => ({automatic:false,delay:0,effects:[effect]}));
  writeBuilds(xml,steps,new Map([["9",9]]));
  const clocks = [...xml.getElementsByTagNameNS("*","cTn")].filter(t => t.hasAttribute("presetID"));
  expect(clocks.map(t => t.getAttribute("autoRev"))).toEqual(["1",null,"1",null]);
  expect(clocks.map(t => t.getAttribute("repeatCount"))).toEqual([null,"2000","2000",null]);
  const data = structuredClone(emptyAnimation);
  const slide = page("s",["9"]);
  builds(data,slide,xml);
  const frames = data.sequences.s.map(f => data.transitions[f.id]);
  expect(frames.map(playbackDuration)).toEqual([1,1,1,1]);
  expect(frames.map(f => f.changes["9"].rotation)).toEqual([90,90,-90,135]);
  const timing = frames[2].changes["9"].timing;
  expect([0,.125,.25,.375,.5,.75,1].map(p => linkProgress(timing,p,1))).toEqual([0,.5,1,.5,0,1,0]);
  expect(linkProgress(timing,.75,2)).toBe(0);
  expect(nativeBuilds(data,"s",[{id:"s",x:0,y:0,width:1920,height:1080},...slide.sheet.items])).toEqual(steps);
});

test("reversing a grouped growth leaves the next build anchored to the previous size", () => {
  const slide = page("s",["a","b"]);
  slide.drawing.targets.set("7",slide.sheet.items);
  for (const item of slide.sheet.items) item.groups = ["pair"];
  const steps = [true,false].map(reverse => ({
    delay:0, automatic:false, effects:[{target:"pair", period:500, grow:[1.5,1.5] as [number,number],
      ...(reverse && {autoReverse:true})}],
  }));
  const root = node("sld");
  writeBuilds(root,steps,new Map([["pair",7]]));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const [a,b] = data.sequences.s.map(f => data.transitions[f.id]);
  expect(a.changes.a.width).toBe(150);
  expect(b.changes.a.width).toBe(150);
  setLinkTiming(a,"a",{...a.changes.a.timing!,cycles:3,duration:3},undefined,["a","b"]);
  expect(a.changes.b.timing).toEqual(a.changes.a.timing);
  const initial = [{id:"s",x:0,y:0,width:1920,height:1080},...slide.sheet.items];
  const plan = nativeBuilds(data,"s",initial)!;
  expect(plan[0].effects[0]).toMatchObject({group:"pair",cycles:3,period:500,autoReverse:true});
  expect(plan[1].effects[0].grow).toEqual([1.5,1.5]);
});

test("changing cycle controls updates native timing in place without rewriting artwork", () => {
  const original = structuredClone(emptyAnimation);
  const slide = page("s",["9"]);
  const root = node("sld");
  writeBuilds(root,[{automatic:false,delay:0,effects:[{target:"9",period:500,cycles:2,spin:5400000}]}],new Map([["9",9]]));
  const effects = builds(original,slide,root);
  const next = structuredClone(original);
  const frame = next.sequences.s[0].id;
  const timing = next.transitions[frame].changes["9"].timing!;
  Object.assign(timing,{cycles:3,autoReverse:true,duration:1.5,ease:"smooth",ramp:[.3,.1]});
  const edits = timingEdits(original,next,{s:{part:"slide",shape:"",effects}})!;
  expect(writeTiming(root,edits.get("slide")!)).toBe(true);
  const copy = structuredClone(emptyAnimation);
  builds(copy,slide,root);
  const track = copy.transitions[copy.sequences.s[0].id].changes["9"];
  expect(track.timing).toEqual(timing);
  expect(track.rotation).toBe(90);
  expect(root.getElementsByTagNameNS("*","animRot")[0].getElementsByTagNameNS("*","cTn")[0].getAttribute("dur")).toBe("250");
});

test("a timed appearance replaces a cut on synchronized group members only", () => {
  const step = {duration:.6, morphs:[], disconnect:[], connect:[], changes:{
    shape:{show:true, appear:"instant", timing:{ease:"cut", duration:.001, offset:.2}},
    label:{show:true, appear:"instant", timing:{ease:"cut", duration:.001, offset:.2}},
    other:{show:false, disappear:"instant", timing:{ease:"cut", duration:.001}},
  }};
  setAppearance(step, "shape", "appear", "fade", ["shape","label","other"]);
  expect(step.changes.shape).toEqual({show:true,appear:"fade",timing:{ease:"linear",duration:.6,offset:.2}});
  expect(step.changes.label).toEqual(step.changes.shape);
  expect(step.changes.other.timing.ease).toBe("cut");
  step.changes.shape.timing.duration = 1.2;
  setAppearance(step, "shape", "appear", "wipe", ["shape","label"]);
  expect(step.changes.shape.timing.duration).toBe(1.2);
  expect(step.changes.label.appear).toBe("fade");
});

test("native visibility commands accept filters, timing edits and resets on the same targets", () => {
  const slide = page("s",["2","3"]);
  const root = node("sld");
  writeBuilds(root, [{automatic:false,delay:100,effects:[
    {target:"2",show:true,period:1}, {target:"3",show:false,period:1},
  ]}],new Map([["2",2],["3",3]]));
  for (const name of ["fade","wipeTop","instant"]) {
    const original = structuredClone(emptyAnimation);
    const effects = builds(original,slide,root);
    const updated = structuredClone(original);
    const frame = updated.sequences.s[0].id;
    const step = updated.transitions[frame];
    setAppearance(step,"2","appear",name);
    setAppearance(step,"3","disappear",name);
    if (name === "wipeTop") step.changes["3"].timing = {ease:"smooth",duration:1.25,ramp:[.2,.3]};
    const edits = timingEdits(original,updated,{s:{part:"slide",shape:"",effects}})!;
    expect(writeTiming(root,edits.get("slide")!)).toBe(true);
    const masks = Array.from(root.getElementsByTagNameNS("*","animEffect"));
    expect(masks.map(m=>m.getAttribute("filter"))).toEqual(name === "instant" ? [] :
      name === "fade" ? ["fade","fade"] : ["wipe(up)","wipe(down)"]);
    const clocks = Array.from(root.getElementsByTagNameNS("*","cTn"));
    expect(new Set(clocks.map(c=>c.getAttribute("id"))).size).toBe(clocks.length);
    const copy = structuredClone(emptyAnimation);
    builds(copy,slide,root);
    const result = copy.transitions[copy.sequences.s[0].id];
    expect(result.changes["2"].appear).toBe(name);
    expect(result.changes["3"].disappear).toBe(name);
    if (name === "wipeTop") expect(result.changes["3"].timing).toEqual(step.changes["3"].timing);
  }
});

test("switching a native build trigger keeps its sibling effects, offsets and neighboring clicks", () => {
  const slide = page("s", ["2", "3"]);
  const root = node("sld");
  const effects = [
    {target:"2", show:true, filter:"fade", period:400, offset:.6},
    {target:"3", show:true, filter:"fade", period:1000},
  ];
  writeBuilds(root, [
    {automatic:false, delay:200, effects},
    {automatic:false, delay:0, effects:[{target:"3", show:false, filter:"fade", period:500}]},
  ], new Map([["2",2],["3",3]]));
  for (const automatic of [true, false]) {
    const original = structuredClone(emptyAnimation);
    const addresses = {s:{part:"slide", shape:"", effects:builds(original,slide,root)}};
    const next = structuredClone(original);
    Object.assign(next.sequences.s[0], {automatic, delay:automatic ? .3 : .2});
    const edits = timingEdits(original, next, addresses)!;
    expect(writeTiming(root, edits.get("slide")!)).toBe(true);
    const clocks = Array.from(root.getElementsByTagNameNS("*","cTn"));
    const main = clocks.find(n => n.getAttribute("nodeType") === "mainSeq")!;
    const gates = main.getElementsByTagNameNS("*","childTnLst")[0].children;
    expect(Array.from(gates, gate => gate.getElementsByTagNameNS("*","cond")[0].getAttribute("delay")))
      .toEqual([automatic ? "0" : "indefinite", "indefinite"]);
    const copy = structuredClone(emptyAnimation);
    builds(copy, slide, root);
    expect(copy.sequences.s).toHaveLength(2);
    expect(nativeBuilds(copy, "s")[0]).toEqual({automatic,delay:automatic ? 300 : 200,effects});
  }
});

test("a trigger edit cannot retime another build or bypass an event condition", () => {
  for (const shared of [true, false]) {
    const start = node("cond", shared ? {delay:"indefinite"} : {delay:"0",evt:"onClick"});
    const leader = node("cTn", {id:"5",nodeType:"clickEffect"});
    const sibling = node("cTn", {id:"6",nodeType:shared ? "afterEffect" : "withEffect"});
    const gate = node("cTn", {id:"3"}, node("stCondLst",{},start),node("childTnLst",{},leader,sibling));
    const root = node("sld",{},node("cTn",{id:"2",nodeType:"mainSeq"},node("childTnLst",{},node("par",{},gate))));
    expect(writeTiming(root, {effects:new Map([["5",{automatic:true}]])})).toBe(false);
    expect(start.getAttribute("delay")).toBe(shared ? "indefinite" : "0");
    expect(leader.getAttribute("nodeType")).toBe("clickEffect");
  }
});

test("one click can start the first listed effect later than its siblings", () => {
  const original = structuredClone(emptyAnimation);
  const slide = page("s",["2","3"]);
  const root = node("sld");
  const steps = [{automatic:false,delay:200,effects:[
    {target:"2",show:true,filter:"fade",period:400,offset:.6},
    {target:"3",show:true,filter:"fade",period:1000},
  ]}];
  writeBuilds(root,steps,new Map([["2",2],["3",3]]));
  const effects = builds(original,slide,root);
  expect(original.sequences.s).toHaveLength(1);
  const frame = original.sequences.s[0];
  expect(frame.delay).toBe(.2);
  const step = original.transitions[frame.id];
  expect(playbackDuration(step)).toBe(1);
  const timing = linkTiming(step,"2");
  expect(linkProgress(timing,.5,1)).toBe(0);
  expect(linkProgress(timing,.8,1)).toBeCloseTo(.5);
  expect(nativeBuilds(original,"s")).toEqual(steps);
  const next = structuredClone(original);
  next.sequences.s[0].delay = .3;
  next.transitions[frame.id].changes["2"].timing!.offset = .4;
  const edits = timingEdits(original,next,{s:{part:"slide",shape:"",effects}})!;
  expect(writeTiming(root,edits.get("slide")!)).toBe(true);
  const copy = structuredClone(emptyAnimation);
  builds(copy,slide,root);
  const reopened = copy.sequences.s[0];
  expect(reopened.delay).toBe(.3);
  expect(linkTiming(copy.transitions[reopened.id],"2").offset).toBe(.4);
  step.changes["2"].timing = {ease:"cut",duration:0,offset:1.5};
  expect(playbackDuration(step)).toBe(1.5);
  expect(linkProgress(linkTiming(step,"2"),.9,1.5)).toBe(0);
});

test("a visibility build shares a click with motion, growth or paint in either XML order", () => {
  const clock = {target:"9",period:600,ramp:[.25,.5] as [number,number]};
  const spin = {target:"9",period:400,offset:.2,spin:5400000};
  for (const show of [true,false]) for (const action of [
    {...clock,path:"M 0 0 L 0.25 0 E"},
    {...clock,grow:[1.5,1.5] as [number,number]},
    {...clock,paint:{attribute:"fillcolor",color:"#3E7CB1"}},
  ]) {
    const fade = {...clock,show,filter:"fade"};
    for (const effects of [[fade,action,spin],[spin,action,fade]]) {
      const slide = page("s",["9"]);
      const size = {width:1920,height:1080};
      Object.assign(slide.sheet,size);
      slide.drawing.palette = new Palette(node("theme"),node("master"));
      const initial = [{id:"s",x:0,y:0,...size},...slide.sheet.items];
      const root = node("sld");
      writeBuilds(root,[{automatic:false,delay:150,effects}],new Map([["9",9]]));
      const data = structuredClone(emptyAnimation);
      builds(data,slide,root);
      const saved = structuredClone(data);
      expect(nativeBuilds(data,"s",initial)).toEqual([{automatic:false,delay:150,effects:[fade,action,spin]}]);
      expect(data).toEqual(saved);
      const patch = data.transitions[data.sequences.s[0].id].changes["9"];
      patch.opacity = .25;
      expect(nativeBuilds(data,"s",initial)).toBeUndefined();
    }
  }
});

test("a reversing group transform reaches its full orbit before settling for the next click", () => {
  for (const reverse of ["grow", "spin", "both"]) for (const spinFirst of [true, false]) {
    const slide = page("s", ["a", "b"]);
    const items = slide.sheet.items;
    items[1].x = 300;
    items.forEach(item => item.groups = ["g"]);
    slide.drawing.targets.set("7", items);
    const spin = { target: "g", period: 500, spin: 5400000, autoReverse: reverse !== "grow" };
    const grow = { target: "g", period: 500, grow: [2, 2] as [number, number], autoReverse: reverse !== "spin" };
    const root = node("sld");
    writeBuilds(root, [
      { automatic: false, delay: 0, effects: spinFirst ? [spin, grow] : [grow, spin] },
      { automatic: false, delay: 0, effects: [{ ...spin, autoReverse: false }] },
    ], new Map([["g", 7]]));
    const data = structuredClone(emptyAnimation);
    builds(data, slide, root);
    const [first, next] = data.sequences.s.map(frame => data.transitions[frame.id]);
    const objects = Object.fromEntries(items.map(item => [item.id, { ...item, parent: "s" }]));
    const peak = groupCenters(objects, first, .5, 1);
    expect(peak.get("a")?.x).toBeCloseTo(200);
    expect(peak.get("a")?.y).toBeCloseTo(-280);
    const end = groupCenters(objects, first, 1, 1);
    expect(end.get("a")?.x).toBeCloseTo(reverse === "grow" ? 200 : reverse === "spin" ? -100 : 50);
    expect(end.get("a")?.y).toBeCloseTo(reverse === "grow" ? -130 : 20);
    expect(next.changes.a.x).toBeCloseTo(reverse === "grow" ? 300 : reverse === "spin" ? 100 : 150);
    expect(next.changes.a.y).toBeCloseTo(reverse === "grow" ? 0 : reverse === "spin" ? -320 : -150);
  }
});

test("simultaneous Spin and Grow preserve separate clocks in either source order", () => {
  const grow = {target:"9",period:600,grow:[1.5,1.5] as [number,number]};
  const spin = {target:"9",period:400,offset:.2,autoReverse:true,spin:5400000};
  for (const tracks of [[grow,spin],[spin,grow]]) {
    const slide = page("s",["9"]);
    const root = node("sld");
    const original = structuredClone(emptyAnimation);
    writeBuilds(root,[{automatic:false,delay:0,effects:tracks}],new Map([["9",9]]));
    const effects = builds(original,slide,root);
    expect(original.sequences.s).toHaveLength(1);
    const frame = original.sequences.s[0].id;
    const step = original.transitions[frame];
    expect(playbackDuration(step)).toBe(1);
    expect(step.changes["9"].rotationTiming).toEqual({ease:"linear",spin:true,offset:.2,duration:.8,autoReverse:true});
    expect(linkTiming(step,"9")).toEqual({ease:"linear",duration:.6});
    const initial = [{id:"s",x:0,y:0,width:1920,height:1080},...slide.sheet.items];
    expect(nativeBuilds(original,"s",initial)?.[0].effects).toEqual([grow,spin]);
    const next = structuredClone(original);
    next.transitions[frame].changes["9"].rotationTiming!.duration = .4;
    const edits = timingEdits(original,next,{s:{part:"slide",shape:"",effects}})!;
    expect(writeTiming(root,edits.get("slide")!)).toBe(true);
    const copy = structuredClone(emptyAnimation);
    builds(copy,slide,root);
    expect(nativeBuilds(copy,"s",initial)?.[0].effects).toEqual([grow,{...spin,period:200}]);
  }
});

import presets from "../vendor/drawingml/presets.json";
import { presetCurves, shapeTextBox } from "../src/api/import/presets";

test("shape labels use adjustable inscribed rectangles before insets and rotation", () => {
  const triangle = node("prstGeom", {prst:"triangle"}, node("avLst", {},
    node("gd", {name:"adj", fmla:"val 20000"})));
  expect(shapeTextBox(triangle, 200, 100, [false,false])).toEqual({x:.1, y:.5, width:.5, height:.5});
  expect(shapeTextBox(triangle, 200, 100, [true,true])).toEqual({x:.4, y:0, width:.5, height:.5});
  const custom = node("custGeom", {}, node("gdLst", {}, node("gd", {name:"top", fmla:"*/ h 1 4"})),
    node("rect", {l:"wd4", t:"top", r:"r", b:"b"}));
  expect(shapeTextBox(custom, 300, 120, [false,false])).toEqual({x:.25, y:.25, width:.75, height:.75});
  expect(shapeTextBox(node("prstGeom",{prst:"rect"}), 300, 120, [false,false])).toBeUndefined();
});

test("PowerPoint shapes stay editable across aspect ratios", () => {
  const palette = new Palette(node("theme"), node("master"));
  for (const prst of Object.keys(presets)) {
    const shape = node("sp", {}, node("spPr", {}, node("prstGeom", {prst}),
      node("solidFill", {}, node("srgbClr", {val:"3E7CB1"}))));
    for (const width of [60,116,260]) {
      const layers = shapeLayers(shape, {x:5,y:10,width,height:116}, palette, 1);
      const preset = presets[prst as keyof typeof presets];
      if ("rect" in preset) {
        const box = shapeTextBox(node("prstGeom", {prst}), width, 116, [false, false]);
        expect(box, prst).toBeDefined();
        expect(box!.x >= 0 && box!.x + box!.width <= 1.000001, prst).toBe(true);
        expect(box!.y >= 0 && box!.y + box!.height <= 1.000001, prst).toBe(true);
      }
      const expected = preset.paths.filter(p => p.stroke || p.fill !== "none");
      expect(layers.length,prst).toBe(expected.length);
      for (const layer of layers) {
        expect(layer.x + layer.width/2).toBeCloseTo(5 + width/2);
        expect(layer.y + layer.height/2).toBeCloseTo(68);
        if (["ellipse","roundRect","rect"].includes(prst)) continue;
        if (width === 116 && ["pie","donut","blockArc"].includes(prst)) {
          expect(layer.content.kind).toBe("circle");
          continue;
        }
        if (layer.content.kind !== "path") throw Error(prst);
        for (const p of layer.content.nodes) {
          expect(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1).toBe(true);
          for (const v of [p.handle,p.incoming]) if (v) expect(Number.isFinite(v.x+v.y)).toBe(true);
        }
      }
    }
  }
});

test("PowerPoint guide overrides precede reflections and arc tangents survive import", () => {
  const triangle = node("prstGeom", {prst:"triangle"}, node("avLst", {},
    node("gd", {name:"adj",fmla:"val 20000"})));
  expect(presetCurves(triangle,200,100)[0].content.nodes[1].x).toBeCloseTo(.2);
  expect(presetCurves(triangle,200,100,true)[0].content.nodes[1].x).toBeCloseTo(.8);
  const arc = node("path", {w:"200",h:"100"}, node("moveTo",{},node("pt",{x:"200",y:"50"})),
    node("arcTo",{wR:"100",hR:"50",stAng:"0",swAng:"-5400000"}));
  const { nodes } = readCurve(arc)!;
  expect(nodes[0].handle!.y).toBeCloseTo(-.276142,5);
  expect(nodes[1].x).toBeCloseTo(.5);
  expect(nodes[1].y).toBeCloseTo(0);
  expect(nodes[1].incoming!.x).toBeCloseTo(.276142,5);
});

import { contours, pathData, worldKnots } from "../src/api/path";
import { nearestSegment, splitSegment } from "../src/api/bend";

test("PowerPoint cutouts keep separate closing edges during editing and export", () => {
  const frame = presetCurves(node("prstGeom", {prst:"frame"}),100,100)[0].content;
  const nodes = worldKnots(frame,{x:0,y:0,width:100,height:100});
  const [outer,inner] = contours(nodes);
  expect(outer.length).toBe(4);
  expect(inner.length).toBe(4);
  expect(pathData(nodes,true).match(/Z/g)).toHaveLength(2);
  const tip = {x:(inner[0].x+inner[3].x)/2,y:(inner[0].y+inner[3].y)/2};
  expect(nearestSegment(nodes,true,tip).distance).toBeCloseTo(0,3);
  expect(contours(splitSegment(nodes,true,tip)!.nodes).map(path => path.length)).toEqual([4,5]);
  const props = node("spPr");
  writeCurve(props,frame);
  const path = props.getElementsByTagNameNS("*","path")[0];
  expect(path.getElementsByTagNameNS("*","close")).toHaveLength(2);
  expect(readCurve(path)).toEqual(frame);
});

test("mixed PowerPoint outlines close the perimeter without connecting open details", () => {
  const cube = presetCurves(node("prstGeom", {prst:"cube"}),100,100);
  expect(cube.map(p => p.fill)).toEqual(["norm","darkenLess","lightenLess","none"]);
  const outline = cube[3].content;
  const [rim,...details] = contours(outline.nodes);
  expect(outline.closed).toBe(false);
  expect(rim.at(-1)).toMatchObject({x:rim[0].x,y:rim[0].y});
  expect(details.map(p => p.length)).toEqual([3,2]);
  expect(pathData(outline.nodes,false).match(/M/g)).toHaveLength(3);
});

import { objectEffects, objectPose } from "../src/api/cels/object-effects";

test("PowerPoint movement presets round-trip on both edges of a visibility interval", () => {
  for (const [preset, { id, subtype }] of Object.entries(movementPresets)) {
    const steps = [true,false].map(show => ({
      automatic:false, delay:0, effects:[{target:"9", period:1000, show, preset}],
    }));
    const root = node("sld");
    writeBuilds(root, steps, new Map([["9",9]]));
    const clocks = Array.from(root.getElementsByTagNameNS("*","cTn")).filter(el => el.hasAttribute("presetID"));
    expect(clocks.map(el => [el.getAttribute("presetID"),el.getAttribute("presetSubtype")]))
      .toEqual(steps.map(() => [String(id),String(subtype)]));
    if (preset === "peekBottom") {
      expect(Array.from(root.getElementsByTagNameNS("*","animEffect"), n => n.getAttribute("filter")))
        .toEqual(["wipe(up)","wipe(down)"]);
    }
    const data = structuredClone(emptyAnimation);
    builds(data, page("s", ["9"]), root);
    expect(nativeBuilds(data, "s")).toEqual(steps);
  }
});

test("movement resolves relative to the resting box on a displaced slide", () => {
  const slide = {x:-2300, y:170, width:1920, height:1080};
  const object = {x:-1900, y:410, width:500, height:200};
  for (const preset of Object.values(objectEffects)) {
    expect(objectPose(preset, object, slide, 1, false)).toEqual({x:-1650,y:510,sx:1,sy:1});
  }
  const left = objectPose(objectEffects.stretchLeft, object, slide, .25, true);
  expect(left.x - left.sx*object.width/2).toBe(object.x);
  expect(objectPose(objectEffects.peekBottom, object, slide, .5, false).y).toBe(622.5);
  expect(objectPose(objectEffects.swivelHorizontal, object, slide, .6, false).sx).toBe(-1);
  const spiral = objectPose(objectEffects.spiral, object, slide, 0, false);
  expect(spiral.x).toBeCloseTo(slide.x);
  expect(spiral.y).toBeCloseTo(slide.y+slide.height);
});

test("Flash Once leaves the object hidden after each click", () => {
  const root = node("sld");
  const steps = (["in","out"] as const).map(flash => ({
    automatic:false, delay:0, effects:[{target:"9", period:1000, show:flash==="in", flash}],
  }));
  writeBuilds(root, steps, new Map([["9",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data, page("s", ["9"]), root);
  for (const {id} of data.sequences.s) expect(data.transitions[id].changes["9"].show).toBe(false);
  expect(nativeBuilds(data, "s")).toEqual(steps);
});

test("one emphasis can recolor a shape, its outline and a delayed label on the same click", () => {
  const slide = page("s", ["box","label"]);
  const [shape,label] = slide.sheet.items;
  label.content = {kind:"text",text:"Hello"};
  shape.style = {...defaultCircle,fill:"#112233",stroke:"#AABBCC",strokeWidth:2};
  label.style = {...defaultCircle,typography:defaultType,fill:"#000000"};
  slide.drawing.targets.set("9", [shape,label]);
  Object.assign(slide.drawing,{palette:new Palette(node("theme"),node("master"))});
  const behavior = (name: string, dur: string, delay = "0") => node("cBhvr", {},
    node("cTn", {dur}, node("stCondLst", {}, node("cond",{delay}))),
    node("tgtEl", {}, node("spTgt",{spid:"9"})),
    node("attrNameLst", {}, Object.assign(node("attrName"),{textContent:name})));
  const paint = (name: string, val: string, delay = "0") => node("animClr",{clrSpc:"rgb"},
    behavior(name,"500",delay), node("to",{},node("srgbClr",{val})));
  const root = node("timing",{},node("cTn",{id:"17",nodeType:"clickEffect",presetClass:"emph"},
    node("childTnLst",{},
      node("set",{},behavior("fill.on","1"),node("to",{},node("strVal",{val:"true"}))),
      paint("style.color","FFFFFF","250"),paint("fillcolor","CC0000"),paint("stroke.color","336699"))));
  const animation = structuredClone(emptyAnimation);
  const effects = builds(animation,slide,root);
  expect(animation.sequences.s).toHaveLength(1);
  const [frame] = animation.sequences.s;
  expect(frame).toMatchObject({automatic:false,delay:0});
  expect(effects[frame.id]).toEqual([{node:"17",targets:["label","box"]}]);
  const step = animation.transitions[frame.id];
  expect(step.changes.box.style).toEqual({fill:"#CC0000",stroke:"#336699"});
  expect(step.changes.label.style).toEqual({fill:"#FFFFFF"});
  expect(playbackDuration(step)).toBe(.75);
  const scene = {...emptyScene,animation,order:["s"],objectOrder:["box","label"],
    objects:{box:{...shape,parent:"s"},label:{...label,parent:"s"}}} as Scene;
  const pose = poseTracks(scene,{owner:"s",index:1});
  const early = pose(.2).objects;
  expect(early.box.style?.fill).toContain("color-mix(in srgb");
  expect(early.box.style?.stroke).toContain("color-mix(in srgb");
  expect(early.label.style?.fill).toBe("#000000");
  expect(pose(.8).objects.label.style?.fill).toContain("color-mix(in srgb");
  expect(pose(1).objects.label.style?.fill).toBe("#FFFFFF");
});

test("discrete color commands preserve shape paint and delayed word switches on one click", () => {
  const slide = page("s", ["box","label"]);
  const [shape,label] = slide.sheet.items;
  label.content = {kind:"text",text:"one two"};
  shape.style = {...defaultCircle,strokeWidth:2};
  label.style = {...defaultCircle,typography:{...defaultType,runs:[{start:0,end:3,bold:true}]}};
  slide.drawing.targets.set("9", [shape,label]);
  Object.assign(slide.drawing,{palette:new Palette(node("theme"),node("master"))});
  const paint = (name:string, color:Element, delay:string, start?:number) => node("set",{},
    node("cBhvr",{},node("cTn",{dur:"1",fill:"hold"},node("stCondLst",{},node("cond",{delay}))),
      node("spTgt",{spid:"9"},...(start === undefined ? [] :
        [node("txEl",{},node("charRg",{st:String(start),end:String(start+3)}))])),
      Object.assign(node("attrName"),{textContent:name})),
    node("to",{},node("clrVal",{},color)));
  const root = node("timing",{},node("cTn",{nodeType:"clickEffect",presetClass:"emph"},
    paint("style.color",node("srgbClr",{val:"00FF00"}),"600",4),
    paint("stroke.color",node("srgbClr",{val:"336699"}),"0"),
    paint("fillcolor",node("srgbClr",{val:"CC0000"}),"0"),
    paint("style.color",node("srgbClr",{val:"FF0000"}),"200",0)));
  root.append(node("cTn",{nodeType:"clickEffect",presetClass:"emph"},
    paint("style.color",node("srgbClr",{val:"112233"}),"0"),
    paint("style.color",node("srgbClr",{val:"AA0088"}),"300",0)));
  const animation = structuredClone(emptyAnimation);
  builds(animation,slide,root);
  expect(animation.sequences.s.map(f => [f.automatic, f.delay])).toEqual([
    [false,0], [true,.2], [true,.4], [false,0], [true,.3],
  ]);
  const step = animation.transitions[animation.sequences.s[0].id];
  expect(step.changes.box.style).toEqual({fill:"#CC0000",stroke:"#336699"});
  expect(step.changes.box.timing?.ease).toBe("cut");
  expect(playbackDuration(step)).toBe(0);
  const scene = {...emptyScene,animation,order:["s"],objectOrder:["box","label"],
    objects:{box:{...shape,parent:"s"},label:{...label,parent:"s"}}} as Scene;
  const pose = (index:number) => poseTracks(scene,{owner:"s",index})();
  const first = {start:0,end:3,bold:true,fill:"#FF0000"};
  expect(pose(1).objects.label.style?.typography?.runs).toEqual(label.style.typography!.runs);
  expect(pose(2).objects.label.style?.typography?.runs).toEqual([first]);
  expect(pose(3).objects.label.style?.typography?.runs).toEqual([first,{start:4,end:7,fill:"#00FF00"}]);
  expect(pose(4).objects.label.style?.typography?.runs?.map(r => r.fill)).toEqual(["#112233","#112233","#112233"]);
  expect(pose(5).objects.label.style?.typography?.runs?.map(r => r.fill)).toEqual(["#AA0088","#112233","#112233"]);
});

test("PowerPoint emphasis targets shape paint, label paint and temporary opacity separately", () => {
  const slide = page("s", ["9","10"]);
  const [shape, label] = slide.sheet.items;
  label.content = {kind:"text",text:"Test"};
  slide.drawing.targets.set("9", [shape, label]);
  Object.assign(slide.drawing, {palette:new Palette(node("theme"), node("master"))});
  const steps = ["fillcolor","stroke.color","style.color"].map(attribute => ({
    automatic:false, delay:0,
    effects:[{target:attribute === "style.color" ? "10" : "9", period:1000, paint:{attribute,color:"#ED7D31"}}],
  }));
  const root = node("sld");
  writeBuilds(root, [...steps, {automatic:false, delay:0, effects:[{target:"9",period:1000,temporaryOpacity:.5}]}],
    new Map([["9",9],["10",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data, slide, root);
  const changes = data.sequences.s.map(({id}) => data.transitions[id].changes);
  expect(changes.map(Object.keys)).toEqual([["9"],["9"],["10"],["9","10"]]);
  expect(changes[0]["9"].style).toEqual({fill:"#ED7D31"});
  expect(changes[1]["9"].style).toEqual({stroke:"#ED7D31"});
  expect(changes[2]["10"].timing?.rgb).toBe(true);
  expect(changes[3]["9"].timing?.temporaryOpacity).toBe(.5);
  expect(data.transitions.s?.changes["9"]?.show).toBeUndefined();
  const result = nativeBuilds(data, "s", [slide.sheet, shape, label]);
  expect(result?.slice(0,3)).toEqual(steps);
  expect(result?.[3].effects.map(e => e.temporaryOpacity)).toEqual([.5,.5]);
});

import { rotateHue } from "../src/api/cels/hue";

test("complementary and contrasting colors preserve relative hue on native round trips", () => {
  const steps = [120,-120,10842353/60000].map(hue => ({
    automatic:false, delay:0, effects:[{target:"9",period:1000,hue}],
  }));
  const root = node("sld");
  writeBuilds(root,steps,new Map([["9",9]]));
  const data = structuredClone(emptyAnimation);
  builds(data,page("s",["9"]),root);
  expect(nativeBuilds(data,"s")).toEqual(steps);
  const colors = Array.from(root.getElementsByTagNameNS("*","animClr"));
  expect(colors).toHaveLength(9);
  expect(colors[3].getAttribute("dir")).toBe("ccw");
  for (const command of colors.slice(3,6)) command.setAttribute("dir","cw");
  const clockwise = structuredClone(emptyAnimation);
  builds(clockwise,page("s",["9"]),root);
  expect(nativeBuilds(clockwise,"s")?.[1].effects[0].hue).toBe(240);
  expect(data.transitions.s?.changes["9"]).toBeUndefined();
  expect(rotateHue("#3E7CB1",120)).toBe("#B13E7C");
  expect(rotateHue("#B13E7C80",240)).toBe("#3E7CB180");
  expect(rotateHue("#FFFFFF",120)).toBe("#FFFFFF");
});

import { pictureCrop, pictureLayer } from "../src/api/import/picture";
import { mixCrop } from "../src/api/morph/image";

test("picture adjustments preserve signed percentages and shared source colors through shape import", async () => {
  const palette = new Palette(node("theme"), node("master"));
  const box = {x:0,y:0,width:320,height:180};
  const pictures = {save:async (src:string) => ({src})};
  const links = new Map([["rId4","assets/photo.png"]]);
  // Red and green samples from the reference slide, before display color conversion.
  for (const [brightness, contrast, red, green] of [
    [30, 0, 255, 77], [0, 30, 255, 0], [-30, -30, 152, 0], [30, 30, 255, 38],
    [40, -60, 250, 148], [-40, 60, 255, 0], [0, -100, 128, 128], [0, 100, 255, 0],
  ]) {
    const tone = node("lum", {bright:brightness+"%", contrast:String(contrast*1000)});
    const fill = node("blipFill", {}, node("blip", {"r:embed":"rId4"}, tone));
    const picture = await pictureLayer(fill, box, links, pictures);
    const [layer] = shapeLayers(node("pic", {}, fill), box, palette, 1, picture);
    expect(layer.content).toMatchObject({kind:"image",src:"assets/photo.png"});
    expect(layer.style?.brightness ?? 0).toBe(brightness);
    expect(layer.style?.contrast ?? 0).toBe(contrast);
    const m = imageColorMatrix(layer.style)!;
    const sample = (row:number) => Math.round(255*Math.min(1,Math.max(0,m[row]+m[row+4])));
    expect(sample(0)).toBe(red);
    expect(sample(5)).toBe(green);
    expect(m.slice(15)).toEqual([0,0,0,1,0]);
  }
  expect(imageColorMatrix({brightness:0, contrast:0})).toBeUndefined();
  const mono = imageColorMatrix({grayscale:100, brightness:30})!;
  expect(mono.slice(0,5)).toEqual(mono.slice(5,10));
  expect(Math.round((mono[0]+mono[4])*255)).toBe(131);
});

test("oval and grayscale are independent picture settings on a shared asset", async () => {
  const palette = new Palette(node("theme"), node("master"));
  const box = {x:0,y:0,width:320,height:180};
  const pictures = {save:async (src:string) => ({src})};
  const links = new Map([["rId4","assets/photo.png"]]);
  for (const oval of [true,false]) for (const gray of [true,false]) {
    const blip = node("blip", {"r:embed":"rId4"}, ...(gray ? [node("grayscl")] : []));
    const fill = node("blipFill", {}, blip, node("srcRect", {l:"10%"}));
    const picture = await pictureLayer(fill, box, links, pictures);
    const shape = node("pic", {}, fill, node("spPr", {}, node("prstGeom", {prst:oval ? "ellipse" : "rect"})));
    const [layer] = shapeLayers(shape, box, palette, 1, picture);
    expect(layer.content).toMatchObject({kind:"image",src:"assets/photo.png",crop:[.1,0,0,0]});
    expect(layer.style?.oval ?? 0).toBe(oval ? 100 : 0);
    expect(layer.style?.grayscale ?? 0).toBe(gray ? 100 : 0);
  }
});

test("picture fills resolve the owning part and compose source crop with destination offsets", async () => {
  const box = { x:0, y:0, width:320, height:180 };
  const pictures = {save:async (path: string) => ({src:path})};
  const blip = node("blip", {"r:embed":"rId4"}, node("alphaModFix", {amt:"50000"}));
  const source = node("srcRect", {l:"25%"});
  const inset = node("blipFill", {}, blip, source, node("stretch", {}, node("fillRect", {l:"25000", r:"12500"})));
  const links = new Map([["rId4","master.png"]]);
  expect(await pictureLayer(inset, box, links, pictures)).toEqual({
    x:80, y:0, width:200, height:180, opacity:.5,
    content:{kind:"image",src:"master.png",crop:[.25,0,0,0]},
  });
  const wide = node("blipFill", {}, blip, source, node("stretch", {}, node("fillRect", {l:"-25000", r:"-50000"})));
  const image = await pictureLayer(wide, box, links, pictures);
  expect(image).toMatchObject(box);
  expect(image?.content.crop?.[0]).toBeCloseTo(5/14);
  expect(image?.content.crop?.[2]).toBeCloseTo(3/14);
  expect(await pictureLayer(inset, box, new Map(), pictures)).toBeUndefined();
});

test("edited picture backgrounds replace their source fill exactly once", () => {
  const item = {x:0,y:0,width:320,height:180,parent:"s",content:{kind:"image" as const, src:"assets/test.png"}};
  const slide = {x:0,y:0,width:320,height:180,name:null,background:"#FFFFFF",children:["photo"]};
  const original: Scene = {...emptyScene,order:["s"],slides:{s:slide},objectOrder:["photo"],objects:{photo:item}};
  const part = "slide.xml";
  const addresses = {s:{part,shape:""},photo:{part,shape:"",inherited:"background" as const}};
  expect(slideEdits(original, original, addresses)?.size).toBe(0);
  const resized = structuredClone(original);
  resized.objects.photo.width = 160;
  const patch = slideEdits(original, resized, addresses)?.get(part);
  expect(patch?.background).toBe("#FFFFFF");
  expect(patch?.insertions?.map(i => i.item.width)).toEqual([160]);
  const recolored = structuredClone(original);
  recolored.slides.s.background = "#123456";
  const paint = slideEdits(original, recolored, addresses)?.get(part);
  expect(paint?.background).toBe("#123456");
  expect(paint?.insertions?.map(i => i.item.width)).toEqual([320]);
});

test("native pictures keep signed crop insets, the full asset reference and DrawingML element order", () => {
  const tree = node("spTree"), root = node("sld", {}, node("cSld", {}, tree));
  const src = "assets/bands.png";
  const insertions = [.125, -.125].map(edge => ({item:{
    x:0, y:0, width:1920, height:1080, parent:"slide",
    content:{ kind:"image" as const, src, crop:[edge,0,edge,0] as [number,number,number,number] },
  }}));
  expect(writeSlide(root, {insertions}, 1, new Map([[src,"rId9"]]))).toBe(true);
  const fills = Array.from(root.getElementsByTagNameNS("*","blipFill"));
  expect(fills.map(pictureCrop)).toEqual(insertions.map(o => o.item.content.crop));
  for (const fill of fills) {
    expect(Array.from(fill.children, c => c.localName)).toEqual(["blip","srcRect","stretch"]);
    expect(fill.children[0].getAttribute("r:embed")).toBe("rId9");
  }
  expect(pictureCrop(node("blipFill"))).toBeUndefined();
  expect(() => pictureCrop(node("blipFill",{},node("srcRect",{l:"50000",r:"50000"})))).toThrow();
});

test("editing and resetting a picture crop preserves the asset, margin and shape transform", async () => {
  const box = { x:0, y:0, width:320, height:180 };
  const pictures = { save:async (path: string) => ({src:path}) };
  const links = new Map([["rId4","figure.png"]]);
  for (const picture of [true, false]) {
    const target = node("fillRect", {l:"-25%", t:"10000", r:"-20000"});
    const fill = node("blipFill", {}, node("blip", {"r:embed":"rId4"}), node("stretch", {}, target));
    const transform = node("xfrm", {flipH:"1", rot:"900000"});
    const shape = picture ? node("pic", {}, fill, node("spPr", {}, transform))
      : node("sp", {}, node("spPr", {}, transform, fill));
    expect(writeShape(shape, {pictureCrop:[.1,-.05,.2,0], pictureOpacity:.6})).toBe(true);
    expect(Array.from(fill.children, c => c.localName)).toEqual(["blip","srcRect","stretch"]);
    const layer = await pictureLayer(fill, box, links, pictures);
    expect(layer).toMatchObject({x:0,y:18,width:320,height:162,opacity:.6,
      content:{kind:"image",src:"figure.png",crop:[.1,-.05,.2,0]}});
    expect(writeShape(shape, {pictureCrop:[0,0,0,0]})).toBe(true);
    expect((await pictureLayer(fill, box, links, pictures))?.content.crop).toBeUndefined();
    expect(transform.getAttribute("flipH")).toBe("1");
    expect(transform.getAttribute("rot")).toBe("900000");
  }
});

test("picture Morph moves the original ink linearly through a changing crop", () => {
  const box = {x:0,y:0,width:1920,height:1080};
  const [left,top,right,bottom] = mixCrop(box,box,.5,[.125,0,.125,0],[-.125,0,-.125,0]);
  expect([top,bottom]).toEqual([0,0]);
  expect(left).toBeCloseTo(.03125);
  expect(right).toBeCloseTo(.03125);
  expect(box.width / (1-left-right)).toBeCloseTo((2560+1536)/2);
  const [x] = mixCrop(box,{...box,width:960},.5,undefined,[.5,0,0,0]);
  expect(x).toBeCloseTo(.25);
});

import { STRINGS } from "../src/assets/strings.js";

test("converted motion presets are ordinary choices in the animation inspector", () => {
  for (const [effects, presets] of [[objectEffects, movementPresets], [flightEdges, flightPresets], [zoomEffects, zoomPresets]]) {
    expect(Object.keys(effects).sort()).toEqual(Object.keys(presets).sort());
    for (const [name, effect] of Object.entries(effects)) {
      expect(STRINGS.animation.effects).toHaveProperty(name);
      for (const key of ["id", "subtype", "expression", "enter", "exit"]) expect(effect).not.toHaveProperty(key);
    }
  }
});

test("picture flips and quarter turns write native axes around the original center", () => {
  const tree = node("spTree"), root = node("sld", {}, node("cSld", {}, tree));
  const src = "assets/bands.png";
  const insertions = [false, true].map(transpose => ({ item: {
    x: 100, y: 80, width: 200, height: 100, parent: "slide",
    content: { kind: "image" as const, src, mirror: [true, false] as [boolean, boolean], transpose },
  }}));
  expect(writeSlide(root, {insertions}, 1, new Map([[src, "rId1"]]))).toBe(true);
  const transforms = Array.from(root.getElementsByTagNameNS("*", "xfrm"));
  expect(transforms.map(t => ["flipH","flipV","rot"].map(key => t.getAttribute(key)))).toEqual([
    ["1","0",null], ["0","0","5400000"],
  ]);
  const [offset, size] = transforms[1].children;
  expect([offset.getAttribute("x"), offset.getAttribute("y"), size.getAttribute("cx"), size.getAttribute("cy")])
    .toEqual(["150", "30", "100", "200"]);
});

test("merged RTL cells segment shared borders and retain physical slots on export", () => {
  const continuation = node("tc", { hMerge:"true" });
  const table = node("tbl", {}, node("tblPr", { rtl:"1" }),
    node("tblGrid", {}, node("gridCol", {w:"1"}), node("gridCol", {w:"3"})),
    node("tr", {h:"2"}, node("tc", { gridSpan:"2" }), continuation),
    node("tr", {h:"2"}, node("tc"), node("tc")));
  const cells = [...tableCells(table)];
  expect(cells.map(c => [c.x,c.y,c.width])).toEqual([[0,0,1],[.75,.5,.25],[0,.5,.75]]);
  const bottom = cells[0].edges.filter(e => e.part === "lnB");
  expect(bottom.map(e => [e.x,e.length])).toEqual([[.75,.25],[0,.75]]);
  expect(bottom[1].slot).toBe(continuation);
  const change = {stroke:"#123456", weight:6350};
  expect(writeShape(node("graphicFrame", {}, table), {cells:[
    {row:0,column:1,part:"lnB",change}, {row:1,column:1,part:"lnT",change},
    {row:1,column:1,part:"fill",change:{fill:"#B9314F"}},
  ]})).toBe(true);
  expect(continuation.firstElementChild?.firstElementChild?.getAttribute("w")).toBe("6350");
  expect(Array.from(cells[2].cell.firstElementChild!.children).map(n => n.localName)).toEqual(["lnT","solidFill"]);
});

import { Table } from "../src/api/import/table";

test("one editable border retains both adjacent cell addresses and the stronger paint", () => {
  const theme = node("theme");
  const table = node("tbl", {}, node("tblGrid", {}, node("gridCol", {w:"1"}), node("gridCol", {w:"1"})),
    node("tr", {h:"1"},
      node("tc", {}, node("tcPr", {}, node("lnR", {w:"1"}, node("solidFill", {}, node("srgbClr",{val:"AAAAAA"}))))),
      node("tc", {}, node("tcPr", {}, node("lnL", {w:"2"}, node("solidFill", {}, node("srgbClr",{val:"123456"})))))));
  const matrix = { a:1,b:0,c:0,d:1,transformPoint:(p:DOMPointInit) => p } as DOMMatrix;
  const drawing = new Table(matrix, [], new Palette(theme,node("master")));
  const layers = drawing.layers(table,theme,undefined,1,200,60);
  expect(layers).toHaveLength(3);
  expect(new Set(layers.map(l => l.groups?.[0])).size).toBe(1);
  expect(layers[2].style?.stroke).toBe("#123456");
  expect(drawing.addresses.get(layers[2].id)).toEqual({
    row:0,column:1,part:"lnL",opposite:{row:0,column:0,part:"lnR"},
  });
});

import { equationLines } from "../src/api/import/equation-lines";

test("adjacent sans-serif labels share an inline Office equation without adding display leading", () => {
  const label = Object.assign(node("mtext", {mathvariant:"sans-serif"}), {textContent:"\u00a0= 0"});
  const term = Object.assign(node("mi"), {textContent:"x"});
  for (const parts of [[term,label], [label,term], [term,label,term]]) {
    const body = node("txBody");
    writeEquation(body, { root:node("math", {}, ...parts), fill:"#0D1821", size:2800 });
    const paragraph = body.children.find(e => e.localName === "p")!;
    expect(paragraph.getElementsByTagNameNS("*","oMathPara")).toHaveLength(0);
    expect(paragraph.getElementsByTagNameNS("*","oMath")).toHaveLength(parts.length - 1);
    expect(latex(paragraph)).toBe(parts.map(p => p === label ? "\\textsf{ = 0}" : "x").join(""));
  }
});

test("one-sided aligned labels use paragraphs and two-sided equations keep their cells", () => {
  const word = Object.assign(node("mi", {mathvariant:"bold-sans-serif"}), {textContent:"Case"});
  const term = Object.assign(node("mi"), {textContent:"x"});
  for (const side of [0,1]) {
    const rows = [node("mrow", {}, word), term].map(part => {
      const cells = [node("mtd"), node("mtd")];
      cells[side].append(part);
      return node("mtr", {}, ...cells);
    });
    const root = node("math", {}, node("mtable", {columnalign:"right left"}, ...rows));
    const body = node("txBody");
    writeEquation(body, { root, fill:"#0D1821", size:2800 });
    const paragraphs = body.children.filter(e => e.localName === "p");
    expect(paragraphs.map(p => latex(p))).toEqual(["\\mathbfsf{Case}", "x"]);
    expect(paragraphs[0].children[0].getAttribute("algn")).toBe(side ? "l" : "r");
    rows[0].children[1-side].append(term);
    expect(equationLines(root).lines).toEqual([Array.from(root.children)]);
  }
});

test("one DrawingML run keeps its script faces through editing and a native rebuild", () => {
  const theme = node("theme", {}, node("minorFont", {}, node("latin", { typeface: "Body" }),
    node("ea", { typeface: "" }), node("font", { script: "Jpan", typeface: "Kana" }),
    node("font", { script: "Hant", typeface: "Traditional" })));
  const palette = new Palette(theme, node("master"), new Map([["body", "Body"], ["kana", "Kana"],
    ["arabic", "Arabic"], ["traditional", "Traditional"], ["edited", "Edited"]]));
  const letters = "A🙂東京あبِB";
  const run = node("r", {}, node("rPr", { lang: "ja-JP" }, node("ea", { typeface: "+mn-ea" }),
    node("cs", { typeface: "Arabic" })), Object.assign(node("t"), { textContent: letters }));
  const paragraph = node("p", {}, run);
  const shape = node("sp", {}, node("txBody", {}, node("bodyPr", { wrap: "none" }), paragraph));
  const read = () => typeLayer([shape], { x: 0, y: 0, width: 500, height: 100 }, palette, theme, 1/6350, 1)!.style!.typography!;
  const measure = spyOn(textMetrics, "naturalTextSize").mockReturnValue({ width: 180, height: 48, baseline: 36 });
  try {
    const type = read();
    expect(type.font).toBe("Body");
    expect(type.runs).toEqual([{ start: 3, end: 6, font: "Kana" }, { start: 6, end: 8, font: "Arabic" }]);
    run.children[0].setAttribute("lang", "zh-TW");
    expect(read().runs?.[0]).toEqual({ start: 3, end: 5, font: "Traditional" });
    run.children[0].setAttribute("lang", "en-US");
    run.children[0].setAttribute("altLang", "ja-JP");
    expect(read().runs).toEqual(type.runs);
    run.before = piece => paragraph.insertBefore(piece as Element, run);
    run.remove = () => { paragraph.removeChild(run); };
    const edited = { ...type, runs: type.runs!.map(r => ({ ...r, font: "Edited" })) };
    expect(writeLine(paragraph, letters, 0, { scale: 1/6350, type: edited, previous: type, fill: "#000000" })).toBe(true);
    expect(read().runs).toEqual(edited.runs);
  } finally { measure.mockRestore(); }
});

test("native lettering retains the requested families for substituted base text and rich runs", () => {
  const run = node("r", {}, node("t"));
  const paragraph = node("p", {}, run);
  run.before = piece => paragraph.insertBefore(piece as Element, run);
  run.remove = () => { paragraph.removeChild(run); };
  const type = { ...defaultType, font:"fallback:Heading", letterSpacing:1.5, runs:[
    {start:2,end:4,font:"fallback:Caption",kerning:false,letterSpacing:0}, {start:4,end:6,font:"system:Arial",letterSpacing:-1},
  ] };
  expect(writeLine(paragraph,"abcdef",0,{scale:2/12700,type,fill:"#000000"})).toBe(true);
  const families = Array.from(paragraph.getElementsByTagNameNS("*","latin"), face => face.getAttribute("typeface"));
  expect(families).toEqual(["Heading","Caption","Arial"]);
  const thresholds = Array.from(paragraph.getElementsByTagNameNS("*","rPr"), run => run.getAttribute("kern"));
  expect(thresholds).toEqual(["0", "400000", "0"]);
  const spacing = Array.from(paragraph.getElementsByTagNameNS("*","rPr"), run => run.getAttribute("spc"));
  expect(spacing).toEqual(["75", "0", "-50"]);
});

test("a scaled hollow label outlines each native run without outlining the box", () => {
  const plan = shapePlan({
    x:0, y:0, width:400, height:200, parent:"slide", stretch:[2,2], opacity:.5,
    content:{kind:"text",text:"abc"},
    style:{...defaultCircle, fill:"#00000000", stroke:"#B9314F", strokeWidth:3,
      typography:{...defaultType, runs:[{start:1,end:2,bold:true,stroke:"#3E7CB1",strokeWidth:1}]}},
  }, .01);
  expect(plan?.change).toMatchObject({weight:0, stroke:"#00000000"});
  const run = node("r", {}, node("t"));
  const paragraph = node("p", {}, run);
  run.before = piece => paragraph.insertBefore(piece as Element, run);
  run.remove = () => { paragraph.removeChild(run); };
  expect(writeLine(paragraph,"abc",0,plan?.change.lettering)).toBe(true);
  const lines = Array.from(paragraph.getElementsByTagNameNS("*","ln"));
  expect(lines.map(line => line.getAttribute("w"))).toEqual(["600","200","600"]);
  expect(paragraph.getElementsByTagNameNS("*","noFill")).toHaveLength(3);
  for (const [i, line] of lines.entries()) {
    expect(line.getElementsByTagNameNS("*","srgbClr")[0].getAttribute("val")).toBe(i === 1 ? "3E7CB1" : "B9314F");
    expect(line.getElementsByTagNameNS("*","alpha")[0].getAttribute("val")).toBe("50196");
  }
});

test("native point spacing follows line height and size edits independently of paragraph spacing", () => {
  const points = node("spcPts", {val:"3600"});
  const before = node("spcPct", {val:"0"});
  const paragraph = node("p", {}, node("pPr", {}, node("lnSpc", {}, points), node("spcBef", {}, before)));
  const previous = { ...defaultType, size:40, lineHeight:180 };
  for (const [size, lineHeight, expected] of [[40,165,3300], [50,180,4500]]) {
    const type = { ...previous, size, lineHeight };
    expect(writeLine(paragraph, "", 0, { scale:2/12700, type, previous, fill:"#000000" })).toBe(true);
    expect(points.getAttribute("val")).toBe(String(expected));
    expect(before.getAttribute("val")).toBe("0");
  }
});

test("native sums and integrals keep nested bodies, bound placement and ordinary scripts", () => {
  const symbol = (textContent: string) => Object.assign(node("mo"), { textContent });
  const token = (textContent: string) => Object.assign(node("mi"), { textContent });
  const body = node("txBody");
  const root = node("math", {},
    node("munderover", {}, symbol("∑"), token("i"), token("n")),
    node("msubsup", {}, symbol("∫"), token("a"), token("b")),
    node("msub", {}, token("x"), token("i")), symbol("+"),
    node("mrow", {}, node("munder", {}, symbol("∏"), token("k")), token("y")));
  writeEquation(body, { root, fill:"#0D1821", size:2800 });
  const math = body.getElementsByTagNameNS("*","oMath")[0];
  const ops = math.getElementsByTagNameNS("*","nary");
  expect(ops.length).toBe(3);
  expect(ops[0].getElementsByTagNameNS("*","nary")[0]).toBe(ops[1]);
  const source = latex(math);
  expect(source).toBe("\\sum\\limits_{i}^{n} \\int\\nolimits_{a}^{b} {x}_{i}+\\prod\\limits_{k} y");
  expect(mathML(source)).toContain("<munderover>");
  expect(mathML(source)).toContain("<msubsup>");
});

test("missing operator properties default to integral and hidden bounds stay hidden", () => {
  const term = (textContent: string) => Object.assign(node("t"), { textContent });
  const props = node("naryPr", {}, node("subHide", {"m:val":"on"}));
  expect(latex(node("nary", {}, props, node("sub", {}, term("x")), node("sup", {}, term("b")),
    node("e", {}, term("y"))))).toBe("\\int^{b} y");
});

test("slide IDs, embedded pictures and exact durations follow namespaces regardless of prefix", async () => {
  const ns = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const ref = Object.assign(node("sldId", {id:"256"}), {
    getAttributeNS: (uri: string, name: string) => uri === ns && name === "id" ? "slide42" : null,
  });
  expect(relationship(ref, "id")).toBe("slide42");
  const picture = Object.assign(node("blip"), {
    getAttributeNS: (uri: string, name: string) =>
      uri === "http://purl.oclc.org/ooxml/officeDocument/relationships" && name === "embed" ? "photo" : null,
  });
  const image = await pictureLayer(node("blipFill", {}, picture), {x:0,y:0,width:100,height:50},
    new Map([["photo","photo.jpg"]]), {save:async src => ({src})});
  expect(image?.content.src).toBe("photo.jpg");
  const transition = Object.assign(node("transition", {spd:"med", dur:"900"}, node("morph")), {
    getAttributeNS: (uri: string, name: string) =>
      uri === "http://schemas.microsoft.com/office/powerpoint/2010/main" && name === "dur" ? "700" : null,
  });
  const animation = structuredClone(emptyAnimation);
  connect(animation, page("a", []), page("b", [], transition));
  expect(linkTiming(Object.values(animation.transitions)[0], "b").duration).toBe(.7);
});

test("package relationships resolve renamed parts and both escaped and decoded media filenames", async () => {
  const zip = new JSZip();
  const rel = (Id: string, type: string, Target: string, TargetMode = "Internal") =>
    node("Relationship", {Id, Type:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/"+type, Target, TargetMode});
  const xml = new Map([
    ["_rels/.rels", node("Relationships", {}, rel("deck", "officeDocument", "talk/main.xml"))],
    ["talk/_rels/main.xml.rels", node("Relationships", {},
      rel("1", "theme", "external.xml", "External"), rel("2", "theme", "../styles/palette.xml"),
      rel("3", "image", "a%20b.png"), rel("4", "image", "c%20d.png"))],
  ]);
  for (const key of [...xml.keys(), "talk/a%20b.png", "talk/c d.png"]) zip.file(key, "fixture");
  const parts = new Parts(zip);
  parts.xml = async key => xml.get(key)!;
  const key = await parts.presentation();
  expect(key).toBe("talk/main.xml");
  expect(await parts.related(key, "theme")).toBe("styles/palette.xml");
  expect([...await parts.relations(key, "image")]).toEqual([["3","talk/a%20b.png"],["4","talk/c d.png"]]);
});

test("native text keeps mixed small caps and uppercase without changing the source letters", () => {
  const box = { x:10, y:20, width:400, height:200, parent:"slide" };
  const content = { kind:"text", text:"Straße Two" } as const;
  for (const casing of ["uppercase", "small-caps", "lowercase"] as const) {
    const typography = { ...defaultType, casing, runs: [{ start:7, end:10, casing:"normal" as const }] };
    const plan = shapePlan({ ...box, content, style:{ ...defaultCircle, typography } }, .01);
    expect(plan?.change.text).toBe(content.text);
    expect(plan?.change.lettering?.type).toEqual(typography);
  }
});

test("equation ink moves independently of transparent cache margins and text insets", () => {
  const pixels = { data: new Uint8ClampedArray(8 * 4 * 4), width:8, height:4 };
  expect(inkInsets(pixels)).toBeUndefined();
  pixels.data[(8 + 2)*4 + 3] = 1;
  pixels.data[(16 + 5)*4 + 3] = 255;
  const ink = inkInsets(pixels);
  expect(ink).toEqual([.25, .25, .25, .25]);
  const frame = { x:100, y:50, width:200, height:80 };
  const art = { x:-.25, y:-.5, width:1.5, height:2, src:"assets/formula.png", stamp:0 };
  expect(artworkInk(frame, art)).toEqual({ x:50, y:10, width:300, height:160 });
  expect(artworkInk(frame, { ...art, ink })).toEqual({ x:125, y:50, width:150, height:80 });
  pixels.data.fill(255);
  expect(inkInsets(pixels)).toBeUndefined();
});

test("an incoming transition and final advance share the last page without losing builds", () => {
  const addresses = { a: { part: "one", shape: "" }, b: { part: "two", shape: "" } };
  for (const effect of [
    { kind: "push", dir: "u" }, { kind: "split", dir: "in", orient: "vert" }, { kind: "wheel", spokes: 8 },
  ] as const) {
    const original = structuredClone(emptyAnimation);
    const branches = ["Choice", "Fallback"].map(() => node("transition", {}, node(effect.kind)));
    const root = node("sld", {}, ...branches, node("timing", {}, node("cTn", {id:"7"})));
    connect(original, page("a", []), page("b", [], branches[0]));
    const next = structuredClone(original);
    Object.values(next.slideLinks!)[0].effect = effect;
    next.endDelays = { b: 0 };
    const edits = timingEdits(original, next, addresses, "b")!;
    expect([...edits.keys()]).toEqual(["two"]);
    expect(writeTiming(root, edits.get("two")!)).toBe(true);
    for (const transition of branches) {
      const read = structuredClone(emptyAnimation);
      connect(read, page("a", []), page("b", [], transition));
      expect(Object.values(read.slideLinks!)[0].effect).toEqual(effect);
      expect(transition.getAttribute("advTm")).toBe("0");
    }
    expect(root.getElementsByTagNameNS("*","cTn")[0].getAttribute("id")).toBe("7");
    const manual = structuredClone(next);
    delete manual.endDelays;
    expect(writeTiming(root, timingEdits(next, manual, addresses, "b")!.get("two")!)).toBe(true);
    for (const entry of branches) expect(entry.hasAttribute("advTm")).toBe(false);
    next.endDelays = { a: 1 };
    expect(timingEdits(original, next, addresses, "b")).toBeUndefined();
  }
});

import { setSlideEffect } from "../src/api/cels/slide-effect";

test("replacing Morph rewrites both branches and preserves the outgoing advance, sound and builds", () => {
  const addresses = { a: { part: "one", shape: "" }, b: { part: "two", shape: "" } };
  const original = structuredClone(emptyAnimation);
  const primary = node("transition", { "p14:dur": "700", advTm: "1250" }, node("morph"), node("sndAc"));
  const fallback = node("transition", { advTm: "1250" }, node("fade"), node("sndAc"));
  const builds = node("timing", {}, node("cTn", { id: "7" }));
  const root = node("sld", {}, node("AlternateContent", {}, node("Choice", {}, primary), node("Fallback", {}, fallback)), builds);
  connect(original, page("a", ["x"]), page("b", ["y"], primary));
  const next = structuredClone(original);
  const [key, route] = Object.entries(next.slideLinks!)[0];
  const step = next.transitions[key];
  setSlideEffect(route, step, { kind: "push", dir: "r" });
  expect(step.morphs).toEqual(original.transitions[key].morphs);
  expect(linkTiming(step, "b")).toEqual({ ease: "quadratic", duration: .7 });
  const edits = timingEdits(original, next, addresses)!;
  expect(writeTiming(root, edits.get("two")!)).toBe(true);
  expect(root.children[1]).toBe(builds);
  const entries = Array.from(root.getElementsByTagNameNS("*", "transition"));
  expect(entries).toHaveLength(2);
  for (const entry of entries) {
    expect(entry.getAttribute("advTm")).toBe("1250");
    expect(Array.from(entry.children, c => c.localName)).toEqual(["push", "sndAc"]);
    expect(entry.children[0].getAttribute("dir")).toBe("r");
  }
  const imported = structuredClone(emptyAnimation);
  connect(imported, page("a", ["x"]), page("b", ["y"], entries[0]));
  expect(Object.values(imported.slideLinks!)[0].effect).toEqual(route.effect);
  expect(linkTiming(Object.values(imported.transitions)[0], "b")).toEqual(linkTiming(step, "b"));
});

test("switching from an empty cut creates native transitions and keeps custom easing in the editor", () => {
  const original = structuredClone(emptyAnimation);
  connect(original, page("a", []), page("b", []));
  const addresses = { a: { part: "one", shape: "" }, b: { part: "two", shape: "" } };
  for (const kind of ["fade", "cut", "morph", "split"] as const) {
    const next = structuredClone(original);
    const [key, link] = Object.entries(next.slideLinks!)[0];
    const step = next.transitions[key];
    setSlideEffect(link, step, { kind }, kind === "cut");
    const root = node("sld", {}, node("timing"));
    expect(writeTiming(root, timingEdits(original, next, addresses)!.get("two")!)).toBe(true);
    const first = root.getElementsByTagNameNS("*", "transition")[0];
    expect(first.children[0].localName).toBe(kind);
    expect(first.getAttribute("p14:dur")).toBe("600");
    if (kind === "cut") expect(first.children[0].getAttribute("thruBlk")).toBe("1");
    if (kind === "morph") expect(root.getElementsByTagNameNS("*", "fade")).toHaveLength(1);
    const custom = { ease: "ease-in", duration: .9 };
    setLinkTiming(step, "b", custom, "b");
    setSlideEffect(link, step, { kind: "push" });
    expect(linkTiming(step, "b")).toEqual(custom);
  }
});

test("missing and malformed embedded faces leave the requested family available for substitution", async () => {
  const zip = new JSZip();
  zip.file("bad.fntdata", "malformed");
  const parts = new Parts(zip);
  parts.relations = async () => new Map([["r1","missing.fntdata"],["r2","bad.fntdata"]]);
  const entry = node("embeddedFont", {}, node("font", {typeface:"Sample"}),
    node("regular", {"r:id":"r1"}), node("bold", {"r:id":"r2"}));
  const presentation = node("presentation", {}, node("embeddedFontLst", {}, entry));
  expect(await readFontParts(parts, "presentation.xml", presentation)).toEqual(new Map());
});

test("picture repeats keep crop, center alignment, signed offset and alternate reflections", async () => {
  const src = "assets/bands.png", links = new Map([["rId9",src]]);
  const extent = { width: 320, height: 180 };
  const box = {x:0,y:0,width:960,height:540};
  const pictures = { save: async () => ({ src, extent }) };
  const fill = node("blipFill",{}, node("blip",{"r:embed":"rId9"}),
    node("srcRect",{l:"25000"}),node("tile",{algn:"ctr",tx:"16",ty:"-8",flip:"xy",sx:"50000"}));
  const original = await pictureLayer(fill,box,links,pictures,undefined,.5);
  expect(original?.content.tile).toEqual({enabled:true, x:458,y:221,width:60,height:90,flipX:true,flipY:true});
  const tree = node("spTree"), root = node("sld", {}, node("cSld", {}, tree));
  const insertions = [{item:{...original!, parent:"slide"}, extent}];
  expect(writeSlide(root, {insertions}, .5, new Map([[src,"rId9"]]))).toBe(true);
  const output = root.getElementsByTagNameNS("*","blipFill")[0];
  expect(Array.from(output.children,c=>c.localName)).toEqual(["blip","srcRect","tile"]);
  expect(await pictureLayer(output,box,links,pictures,undefined,.5)).toEqual(original);
});

test("restacking complete native shapes preserves IDs and rejects a split caption", () => {
  const part = "ppt/slides/slide1.xml";
  const item = { x:0, y:0, width:100, height:100, parent:"s", content:{kind:"circle" as const} };
  const children = ["back","label","front"];
  const original: Scene = { ...emptyScene, order:["s"], slides:{s:{...item,name:null,children}},
    objectOrder:children, objects:{back:item,label:item,front:item} };
  const addresses = {s:{part,shape:""},back:{part,shape:"12"},label:{part,shape:"12"},front:{part,shape:"5"}};
  const next = structuredClone(original);
  next.slides.s.children = next.objectOrder = ["front","back","label"];
  const stack = slideEdits(original,next,addresses)?.get(part)?.stack;
  expect([...stack!.order.keys()]).toEqual(["5","12"]);
  next.slides.s.children = next.objectOrder = ["back","front","label"];
  expect(slideEdits(original,next,addresses)).toBeUndefined();
  next.slides.s.children = next.objectOrder = ["label","front"];
  delete next.objects.back;
  expect(slideEdits(original,next,addresses)).toBeUndefined();
  next.slides.s.children = next.objectOrder = ["front"];
  delete next.objects.label;
  expect(slideEdits(original,next,addresses)?.get(part)?.stack?.removed).toEqual(new Set(["12"]));
});

import { writeStack } from "../src/api/import/write-stack";

test("PowerPoint stacking moves nested shapes and keeps hidden siblings in their slots", () => {
  const shape = (id: string) => node("sp",{},node("nvSpPr",{},node("cNvPr",{id})));
  const a = shape("1"), b = shape("2"), c = shape("3"), hidden = shape("9");
  const group = node("grpSp",{},a,b);
  const tree = node("spTree",{},group,hidden,c);
  for (const parent of [tree,group]) {
    const children = parent.children as unknown as ChildNode[];
    const attach = (entry: ChildNode) => {
      entry.replaceWith = replacement => { children[children.indexOf(entry)] = replacement as ChildNode; };
      return entry;
    };
    children.forEach(attach);
    parent.ownerDocument.createComment = () => attach({} as Comment) as Comment;
  }
  const order = new Map([["3",0],["2",1],["1",2]]);
  expect(writeStack(tree,{order,removed:new Set()})).toEqual(["3","2","1"]);
  expect(tree.children[0]).toBe(c);
  expect(tree.children[1]).toBe(hidden);
  expect(tree.children[2]).toBe(group);
  expect(group.children[0]).toBe(b);
  expect(group.children[1]).toBe(a);
});

test("theme roles resolve simultaneously and each slide can select its layout or master colors", () => {
  const theme = node("theme", {}, node("clrScheme", {},
    node("dk1", {}, node("sysClr", {lastClr:"111111"})),
    node("lt1", {}, node("srgbClr", {val:"FFFFFF"})),
    node("accent1", {}, node("srgbClr", {val:"112233"})),
    node("accent2", {}, node("srgbClr", {val:"ABCDEF"}))));
  const master = node("master", {}, node("clrMap", {bg1:"lt1",accent1:"accent2",accent2:"accent1"}));
  const layout = node("layout", {}, node("clrMapOvr", {}, node("overrideClrMapping", {bg1:"dk1"})));
  const slide = node("slide", {}, node("clrMapOvr", {}, node("masterClrMapping")));
  const base = new Palette(theme, master, undefined, layout, slide);
  const inverted = new Palette(theme, master, undefined, layout);
  const bg = node("bgRef", {}, node("schemeClr", {val:"bg1"}));
  expect(inverted.paint(bg, "")).toBe("#111111");
  expect(base.paint(bg, "")).toBe("#FFFFFF");
  expect(base.paint(node("rPr", {}, node("schemeClr", {val:"accent2"})), "")).toBe("#112233");
});

test("theme gradients take the reference color, preserve alpha and yield to local fills", () => {
  const gradient = node("gradFill", {}, node("gsLst", {},
    node("gs", {pos:"0"}, node("schemeClr", {val:"phClr"}, node("lumMod", {val:"50000"}))),
    node("gs", {pos:"100000"}, node("schemeClr", {val:"phClr"}, node("alphaMod", {val:"50000"})))));
  const palette = new Palette(node("theme", {}, node("fmtScheme", {},
    node("bgFillStyleLst", {}, gradient), node("fillStyleLst", {}, gradient))), node("master"));
  for (const idx of ["1","1001"]) {
    const ref = node("fillRef", {idx}, node("srgbClr", {val:"4080C0"}, node("alpha", {val:"80000"})));
    expect(palette.surface(node("spPr"), "#FFFFFF", ref)).toEqual({
      fill:"#204060CC", gradient:{kind:"horizontal",color:"#4080C066"},
    });
    expect(palette.surface(node("spPr", {}, node("solidFill", {}, node("sysClr", {val:"window",lastClr:"FFABCD"}))), "#FFFFFF", ref))
      .toEqual({fill:"#FFABCD"});
  }
});

test("theme shade, tint and opacity modifiers apply in source order", () => {
  const theme = node("theme", {}, node("clrScheme", {},
    node("accent1", {}, node("srgbClr", {val:"FFFFFF"}, node("shade", {val:"50%"})))));
  const palette = new Palette(theme, node("master"));
  expect(palette.paint(node("solidFill", {}, node("schemeClr", {val:"accent1"})), "")).toBe("#BCBCBC");
  const color = node("srgbClr", {val:"000000"}, node("tint", {val:"50000"}),
    node("alpha", {val:"60%"}), node("alphaOff", {val:"-20000"}), node("alphaMod", {val:"50%"}));
  expect(palette.paint(node("solidFill", {}, color), "")).toBe("#BCBCBC33");
  const red = node("srgbClr", {val:"FF0000"}, node("satMod", {val:"0"}), node("lumMod", {val:"50%"}));
  expect(palette.paint(node("solidFill", {}, red), "")).toBe("#404040");
});

import { readGraphics } from "../src/api/import/graphics";

test("diagram shapes share a slide target but own their picture relationships and model identities", async () => {
  const links = new Map([["data","data.xml"],["cache","drawing.xml"],["image","slide.png"]]);
  const model = node("dataModel", {}, node("dataModelExt", {relId:"cache"}),
    node("pt", {modelId:"photo"}, node("prSet", {presAssocID:"subject"})),
    node("bg", {}, node("solidFill", {}, node("srgbClr", {val:"339933"}))));
  const frame = node("graphicFrame", {}, node("cNvPr", {id:"4"}), node("relIds", {"r:dm":"data"}),
    node("xfrm", {}, node("off", {x:"0",y:"0"}), node("ext", {cx:"800",cy:"400"})));
  const image = node("sp", {modelId:"photo"}, node("cNvPr", {id:"0"}),
    node("spPr", {}, node("blipFill", {}, node("blip", {"r:embed":"image"}))));
  const tree = node("spTree", {}, frame);
  const original = node("spTree", {}, image);
  const diagrams = await readGraphics(tree,links,{
    xml:async path => path === "data.xml" ? model : node("drawing", {}, original),
    relations:async path => new Map([["image",path+"/photo.png"]]),
  });
  expect(original.children.length).toBe(1);
  const theme = node("theme"), master = node("master");
  const drawing = new Drawing(theme, master, node("layout"), new Palette(theme,master),
    {save:async path => ({src:path})}, links, 1, undefined, false, undefined, diagrams);
  const matrix = {a:1,b:0,c:0,d:1,transformPoint:(p:DOMPoint) => p,
    translate(){return this;}, rotate(){return this;}, scale(){return this;}} as DOMMatrix;
  const layers = await drawing.layers(tree,matrix);
  expect(layers).toMatchObject([
    {width:800,height:400,style:{fill:"#339933"},content:{kind:"rectangle"}},
    {content:{kind:"image",src:"drawing.xml/photo.png"}},
  ]);
  expect(layers[0].groups).toHaveLength(1);
  expect(layers[1].groups).toEqual(layers[0].groups);
  expect(drawing.identities.get(layers[1].id)).toBe("image:photo");
  expect([...drawing.targets.keys()]).toEqual(["4"]);
  for (const id of ["photo","subject"]) {
    const data = structuredClone(emptyAnimation);
    const click = node("cTn", {id:"1",presetClass:"entr",presetID:"1",nodeType:"clickEffect"},
      node("spTgt",{spid:"4"},node("graphicEl",{},node("dgm",{id}))));
    const effects = builds(data,{sheet:{...page("s",[]).sheet,items:layers},drawing},node("timing",{},click));
    expect(effects[data.sequences.s[0].id]).toEqual([{node:"1",targets:[layers[1].id]}]);
  }
  expect(drawing.targets.get("4")).toEqual(layers);
});

import { Chart } from "../src/api/import/chart";

const chartMatrix = { a:.0002,b:0,c:0,d:.0002,transformPoint:({x,y}: DOMPoint) => ({x:x*.0002,y:y*.0002}) } as DOMMatrix;
const chartPoint = (idx:number, textContent:string) =>
  node("pt",{idx:String(idx)},Object.assign(node("v"),{textContent}));

test("a chart's local role map, point indices and click targets stay scoped to its frame", async () => {
  const theme = node("theme",{},node("clrScheme",{},
    node("dk1",{},node("srgbClr",{val:"000000"})),node("lt1",{},node("srgbClr",{val:"FFFFFF"})),
    node("accent1",{},node("srgbClr",{val:"4472C4"}))));
  const master = node("master",{},node("clrMap",{bg1:"dk1"}));
  const row = node("ser",{},node("idx",{val:"3"}),
    node("val",{},node("numCache",{},chartPoint(2,"5"),chartPoint(0,"95"))),
    node("dPt",{},node("idx",{val:"2"}),node("spPr",{},node("solidFill",{},
      node("schemeClr",{val:"bg1"},node("lumMod",{val:"85000"}))))));
  const root = node("chartSpace",{},node("clrMapOvr",{bg1:"lt1"}),node("chart",{},node("plotArea",{},
    node("doughnutChart",{},row,node("holeSize",{val:"50"}),node("dLbls",{},node("showPercent",{val:"1"}))))));
  const tree = node("spTree",{},node("graphicFrame",{},node("cNvPr",{id:"7",name:"!!Revenue"}),node("chart",{"r:id":"rId3"}),
    node("xfrm",{},node("ext",{cx:"4000000",cy:"3000000"}))));
  const links = new Map([["rId3","chart.xml"]]);
  const graphics = await readGraphics(tree,links,{xml:async path => {expect(path).toBe("chart.xml");return root;},relations:async()=>new Map()});
  const palette = new Palette(theme,master);
  const drawing = new Drawing(theme,master,node("layout"),palette,{save:async path=>({src:path})},links,1,undefined,false,undefined,graphics);
  const matrix = {...chartMatrix,translate(){return this;},rotate(){return this;},scale(){return this;}} as DOMMatrix;
  const layers = await drawing.layers(tree,matrix);
  expect(layers).toMatchObject([
    {x:100,y:0,width:600,height:600,content:{kind:"circle",arc:{start:270,sweep:342,ratio:50}},style:{fill:"#4472C4"}},
    {content:{kind:"text",text:"95%"}},
    {content:{kind:"circle",arc:{start:252,sweep:18,ratio:50}},style:{fill:"#D9D9D9"}},
    {content:{kind:"text",text:"5%"}},
  ]);
  expect(palette.scheme("bg1","")).toBe("#000000");
  expect(layers.map(l => drawing.identities.get(l.id))).toEqual([
    "mark:!!Revenue:3:0","label:!!Revenue:3:0","mark:!!Revenue:3:2","label:!!Revenue:3:2",
  ]);
  expect(new Set(layers.map(item=>item.groups?.[0])).size).toBe(1);
  const data = structuredClone(emptyAnimation);
  const click = node("cTn",{id:"1",presetClass:"entr",presetID:"1",nodeType:"clickEffect"},
    node("spTgt",{spid:"7"},node("graphicEl",{},node("chart",{categoryIdx:"2",seriesIdx:"3"}))));
  const effects = builds(data,{sheet:{...page("s",[]).sheet,items:layers},drawing},node("timing",{},click));
  expect(effects[data.sequences.s[0].id]).toEqual([{node:"1",targets:layers.slice(2).map(l=>l.id)}]);
});

test("pie slices below one degree use editable curves and doughnut rings retain independent totals", () => {
  const palette = new Palette(node("theme"),node("master"));
  const row = (a:string,b:string) => node("ser",{},node("val",{},node("numLit",{},chartPoint(0,a),chartPoint(1,b))));
  const root = (plot:Element) => node("chartSpace",{},node("chart",{},node("plotArea",{},plot)));
  const pie = new Chart(chartMatrix,["g"],palette).layers(root(node("pieChart",{},row("1","999"))),3e6,3e6);
  expect(pie[0].content).toMatchObject({kind:"path",closed:true});
  expect(pie[1].content).toMatchObject({kind:"circle",arc:{ratio:0,sweep:359.64}});
  const rings = new Chart(chartMatrix,["g"],palette).layers(root(node("doughnutChart",{},
    node("firstSliceAng",{val:"90"}),row("1","1"),row("0","8"))),3e6,3e6);
  expect(rings).toHaveLength(3);
  expect(rings[0]).toMatchObject({width:450,content:{arc:{start:0,sweep:180}}});
  expect(rings[2]).toMatchObject({width:600,content:{arc:{start:0,sweep:360,ratio:75}}});
});

import { CategoryLayout } from "../src/api/import/category-layout";
import { chartSeries } from "../src/api/import/chart-data";

function barSeries(index:number, values:number[]) {
  return node("ser",{},node("idx",{val:String(index)}),
    node("tx",{},Object.assign(node("v"),{textContent:"Series "+index})),
    node("cat",{},node("strLit",{},chartPoint(0,"April"),chartPoint(1,"May"))),
    node("val",{},node("numLit",{},...values.map((v,i)=>chartPoint(i,String(v))))));
}

test("stacked columns keep independent positive and negative totals and clip at explicit bounds", () => {
  const plot = node("barChart",{},node("grouping",{val:"stacked"}),barSeries(0,[6,-2]),barSeries(1,[4,5]),barSeries(2,[-4,-6]));
  const area = node("plotArea",{},node("layout",{},node("manualLayout")),node("catAx"),
    node("valAx",{},node("scaling",{},node("min",{val:"-5"}),node("max",{val:"10"})),node("majorUnit",{val:"5"})));
  const layout = new CategoryLayout(plot,chartSeries(plot),area,{x:0,y:0,width:400,height:300},12);
  expect(layout.value.ticks.map(t=>t.label)).toEqual(["-5","0","5","10"]);
  expect(layout.category.ticks).toEqual([{at:100,label:"April"},{at:300,label:"May"}]);
  expect(layout.bars.map(({box}) => [box.x,Math.round(box.y),Math.round(box.height)])).toEqual([
    [60,80,120],[260,200,40],[60,0,80],[260,100,100],[60,200,80],[260,240,60],
  ]);
});

test("normalized horizontal bars fill each category, reverse axis direction and preserve series targets", () => {
  const plot = node("barChart",{},node("barDir",{val:"bar"}),node("grouping",{val:"percentStacked"}),
    barSeries(0,[1,15]),barSeries(1,[3,5]));
  const area = node("plotArea",{},plot,node("layout",{},node("manualLayout")),
    node("catAx",{},node("scaling",{},node("orientation",{val:"maxMin"}))),node("valAx"));
  const chart = new Chart(chartMatrix,["g"],new Palette(node("theme"),node("master")));
  const layers = chart.layers(node("chartSpace",{},node("chart",{},area)),4e6,2e6);
  const marks = Array.from(chart.targets.keys());
  expect(marks.map(l=>[l.x,l.y,l.width,l.height])).toEqual([
    [0,60,200,80],[0,260,600,80],[200,60,600,80],[600,260,200,80],
  ]);
  expect(layers.some(l=>l.content.kind==="text" && l.content.text==="100%")).toBe(true);
  expect(chart.targets.get(marks[2])).toEqual({series:1,category:0});
});

test("clustered series fit the requested category gap and overlap without stacking", () => {
  const plot = node("barChart",{},node("grouping",{val:"clustered"}),node("gapWidth",{val:"50"}),
    node("overlap",{val:"50"}),barSeries(0,[1]),barSeries(1,[2]));
  const area = node("plotArea",{},node("layout",{},node("manualLayout")),node("catAx"),node("valAx"));
  const layout = new CategoryLayout(plot,chartSeries(plot),area,{x:0,y:0,width:200,height:200},12);
  expect(layout.bars.map(({box})=>box)).toEqual([
    {x:25,y:100,width:100,height:100},{x:75,y:0,width:100,height:200},
  ]);
});

function seriesChart(plot: Element, blanks = "gap", crossing = "midCat") {
  const area = node("plotArea",{},node("layout",{},node("manualLayout")),plot,
    node("catAx",{},node("delete")),node("valAx",{},node("delete"),node("crossBetween",{val:crossing}),
      node("scaling",{},node("min",{val:"0"}),node("max",{val:"10"}))));
  return node("chartSpace",{},node("chart",{},area,node("dispBlanksAs",{val:blanks})));
}

test("line chart empty cells can break, span, or fall to zero while retaining category positions", () => {
  const row = node("ser",{},node("val",{},node("numLit",{},node("ptCount",{val:"5"}),
    chartPoint(0,"2"),chartPoint(1,"5"),chartPoint(3,"8"),chartPoint(4,"4"))));
  const plot = node("lineChart",{},row);
  for (const [blanks,expected] of [
    ["gap",[[[0,160],[100,100]],[[300,40],[400,120]]]],
    ["span",[[[0,160],[100,100],[300,40],[400,120]]]],
    ["zero",[[[0,160],[100,100],[200,200],[300,40],[400,120]]]],
  ] as const) {
    const chart = new Chart(chartMatrix,["series"],new Palette(node("theme"),node("master")));
    const layers = chart.layers(seriesChart(plot,blanks),2e6,1e6);
    expect(layers.map(l=>l.content.kind === "path" && worldKnots(l.content,l).map(p=>[p.x,Math.round(p.y)]))).toEqual(expected);
  }
});

test("stacked areas close along the preceding series with independently editable boundaries", () => {
  const plot = node("areaChart",{},node("grouping",{val:"stacked"}),barSeries(0,[2,3]),barSeries(1,[4,2]));
  const chart = new Chart(chartMatrix,["series"],new Palette(node("theme"),node("master")));
  const layers = chart.layers(seriesChart(plot),2e6,1e6);
  expect(layers).toHaveLength(2);
  const upper = layers[1];
  expect(upper.content).toMatchObject({kind:"path",closed:true});
  expect(upper.content.kind === "path" && worldKnots(upper.content,upper).map(p=>[p.x,Math.round(p.y)]))
    .toEqual([[0,80],[400,100],[400,140],[0,160]]);
});

test("a chart category build targets one line segment and its marker, leaving adjacent segments untouched", async () => {
  const plot = node("lineChart",{},node("marker",{val:"1"}),node("smooth",{val:"1"}),barSeries(0,[2,5,8,4]));
  const chart = seriesChart(plot,"span","between");
  const click = node("cTn",{id:"9",presetClass:"entr",presetID:"1",nodeType:"clickEffect"},
    node("spTgt",{spid:"8"},node("graphicEl",{},node("chart",{categoryIdx:"2",seriesIdx:"0"}))));
  const tree = node("spTree",{},node("graphicFrame",{},node("cNvPr",{id:"8"}),node("chart",{"r:id":"rId8"}),
    node("xfrm",{},node("ext",{cx:"2000000",cy:"1000000"}))));
  const root = node("sld",{},tree,click);
  const links = new Map([["rId8","chart.xml"]]);
  const graphics = await readGraphics(root,links,{xml:async()=>chart,relations:async()=>new Map()});
  const theme = node("theme"), master = node("master");
  const drawing = new Drawing(theme,master,node("layout"),new Palette(theme,master),{save:async path=>({src:path})},links,1,undefined,false,undefined,graphics);
  const matrix = {...chartMatrix,translate(){return this;},rotate(){return this;},scale(){return this;}} as DOMMatrix;
  const layers = await drawing.layers(tree,matrix);
  expect(layers).toHaveLength(7);
  const line = layers[1];
  expect(line.content.kind==="path" && worldKnots(line.content,line).map(p=>p.x)).toEqual([150,250]);
  const data = structuredClone(emptyAnimation);
  const effects = builds(data,{sheet:{...page("s",[]).sheet,items:layers},drawing},root);
  expect(effects[data.sequences.s[0].id]).toEqual([{node:"9",targets:[line.id,layers[5].id]}]);
});

function numericChart(kind:string, ...options:Element[]) {
  const axes = ["Y","X"].map(val=>node("valAx",{},node("axId",{val}),node("delete"),
    node("scaling",{},node("min",{val:"0"}),node("max",{val:val==="X"?"10":"20"}))));
  const row = node("ser",{},node("xVal",{},node("numLit",{},chartPoint(2,"3"),chartPoint(0,"8"),chartPoint(1,"1"))),
    node("yVal",{},node("numLit",{},chartPoint(0,"2"),chartPoint(1,"5"),chartPoint(2,"8"),chartPoint(3,"4"))),
    ...(kind==="bubbleChart" ? [node("bubble3D"),node("bubbleSize",{},node("numLit",{},
      chartPoint(0,"4"),chartPoint(1,"1"),chartPoint(2,"-2")))] : []));
  const plot = node(kind,{},...options,row,node("axId",{val:"X"}),node("axId",{val:"Y"}));
  const area = node("plotArea",{},node("layout",{},node("manualLayout")),plot,...axes);
  const chart = new Chart(chartMatrix,["series"],new Palette(node("theme"),node("master")));
  return chart.layers(node("chartSpace",{},node("chart",{},area)),2e6,1e6);
}

test("scatter joins paired coordinates by index in series order and respects both axis IDs", () => {
  const lines = numericChart("scatterChart",node("scatterStyle",{val:"line"}));
  expect(lines).toHaveLength(1);
  const line = lines[0];
  expect(line.content.kind==="path" && worldKnots(line.content,line).map(p=>[p.x,p.y]))
    .toEqual([[320,180],[40,150],[120,120]]);
  const markers = numericChart("scatterChart",node("scatterStyle",{val:"marker"}));
  expect(markers).toHaveLength(3);
  expect(markers.every(l=>l.content.kind==="path" && l.content.closed)).toBe(true);
});

test("shaded bubbles size by area or diameter and opt into negative sizes", () => {
  const area = numericChart("bubbleChart");
  expect(area.map(l=>l.width)).toEqual([50,25]);
  expect(area[0]).toMatchObject({content:{kind:"circle"},style:{gradient:{kind:"radial"}}});
  const width = numericChart("bubbleChart",node("sizeRepresents",{val:"w"}),node("showNegBubbles"));
  expect(width.map(l=>l.width)).toEqual([50,12.5,25]);
});

test("radar series close at the first spoke and split into addressable sectors for category builds", () => {
  for (const split of [false,true]) {
    const plot = node("radarChart",{},node("radarStyle",{val:"filled"}),barSeries(0,[10,5,10,5]));
    const chart = new Chart(chartMatrix,["series"],new Palette(node("theme"),node("master")));
    const layers = chart.layers(seriesChart(plot),2e6,1e6,split);
    expect(layers).toHaveLength(split ? 4 : 1);
    const last = layers[layers.length-1];
    expect(last.content).toMatchObject({kind:"path",closed:true});
    expect(last.content.kind==="path" && worldKnots(last.content,last).map(p=>[Math.round(p.x),Math.round(p.y)]))
      .toEqual(split ? [[150,100],[200,0],[200,100]] : [[200,0],[250,100],[200,200],[150,100]]);
    expect(chart.targets.get(last)).toEqual({series:0,category:split ? 0 : -1,role:"trace"});
  }
});

test("radar categories use cached dates and preserve explicit marker suppression", () => {
  const dates = node("numLit",{},Object.assign(node("formatCode"),{textContent:"m/d/yy"}),
    chartPoint(0,"59"),chartPoint(1,"60"),chartPoint(2,"61"));
  const row = node("ser",{},node("cat",{},dates),node("marker",{},node("symbol",{val:"none"})),
    node("val",{},node("numLit",{},chartPoint(0,"2"),chartPoint(1,"4"),chartPoint(2,"6"))));
  const plot = node("radarChart",{},node("radarStyle",{val:"marker"}),row);
  expect(chartSeries(plot)[0].data.map(pt=>pt.category)).toEqual(["2/28/00","2/29/00","3/1/00"]);
  expect(chartSeries(plot,"gap",true)[0].data.map(pt=>pt.category)).toEqual(["2/29/04","3/1/04","3/2/04"]);
  const chart = new Chart(chartMatrix,["series"],new Palette(node("theme"),node("master")));
  expect(chart.layers(seriesChart(plot),2e6,1e6)).toHaveLength(1);
});

test("3D areas project back to front and preserve every face of a category build", () => {
  const plot = node("area3DChart",{},node("grouping",{val:"standard"}),barSeries(0,[3,5,3]),barSeries(1,[4,8,6]));
  const root = seriesChart(plot);
  const chart = new Chart(chartMatrix,["series"],new Palette(node("theme"),node("master")));
  const layers = chart.layers(root,2e6,1e6,true);
  expect(chart.targets.get(layers[0])?.series).toBe(1);
  expect(chart.targets.get(layers[layers.length-1])?.series).toBe(0);
  for (const series of [0,1]) for (const category of [1,2]) {
    const marks = layers.filter(l=>chart.targets.get(l)?.series===series && chart.targets.get(l)?.category===category);
    expect(marks.length).toBeGreaterThan(1);
    expect(new Set(marks.map(l=>chart.targets.get(l)?.role)).size).toBe(marks.length);
    expect(marks.every(l=>l.content.kind==="path" && l.content.closed)).toBe(true);
  }
});

test("projected columns honor hidden depth labels and keep bars on a common front plane when clustered", () => {
  const plot = node("bar3DChart",{},node("grouping",{val:"clustered"}),barSeries(0,[3]),barSeries(1,[3]));
  const area = node("plotArea",{},node("layout",{},node("manualLayout")),plot,node("catAx",{},node("delete")),
    node("valAx",{},node("delete")),node("serAx",{},node("tickLblPos",{val:"none"})));
  const root = node("chartSpace",{},node("chart",{},node("view3D",{},node("rotX",{val:"0"}),node("rotY",{val:"0"})),area));
  const chart = new Chart(chartMatrix,["series"],new Palette(node("theme"),node("master")));
  const layers = chart.layers(root,2e6,1e6);
  expect(layers).toHaveLength(2);
  expect(layers.every(l=>l.content.kind==="path" && l.content.closed)).toBe(true);
  expect(layers[0].y).toBe(layers[1].y);
  expect(layers[0].x).not.toBe(layers[1].x);
});

import { mergeFields } from "../src/api/cels/values";

test("font color builds follow paragraph breaks and animate the ink of styled words", () => {
  const slide = page("s", ["9"]);
  const label = slide.sheet.items[0];
  label.content = {kind:"text",text:"😀\nA\nBC\nD"};
  const mark = { start: 5, end: 6, bold: true, fill: "#0000FF" };
  label.style = { ...defaultCircle, fill: "#000000", typography: { ...defaultType, runs:[mark] } };
  slide.drawing.textPositions.set("9", { rows:[0,1,3,4], replacements:[] });
  Object.assign(slide.drawing, {palette:new Palette(node("theme"), node("master"))});
  const root = node("sld");
  writeBuilds(root, ["#FF0000","#00FF00","#FFFF00"].map(color => ({
    automatic:false, delay:0, effects:[{target:"9",period:1000,paint:{attribute:"style.color",color}}],
  })), new Map([["9",9]]));
  root.getElementsByTagNameNS("*","spTgt")[0].append(node("txEl",{},node("pRg",{st:"1",end:"1"})));
  root.getElementsByTagNameNS("*","spTgt")[2].append(node("txEl",{},node("charRg",{st:"3",end:"4"})));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const [first, second, third] = data.sequences.s.map(({id}) => data.transitions[id].changes["9"]);
  expect(first.style).toEqual({typography:{runs:[
    {start:3,end:5,fill:"#FF0000"}, {...mark,fill:"#FF0000"}, {start:6,end:7,fill:"#FF0000"},
  ]}});
  const mid = mergeFields({style:label.style},first,.5,true);
  expect(mid.style.typography.runs.map(r => r.fill)).toEqual([
    "color-mix(in srgb, #000000 50%, #FF0000)", "color-mix(in srgb, #0000FF 50%, #FF0000)",
    "color-mix(in srgb, #000000 50%, #FF0000)",
  ]);
  expect(second.style.fill).toBe("#00FF00");
  expect(second.style.typography.runs[1]).toEqual({...mark,fill:"#00FF00"});
  expect(third.style.typography.runs.slice(0,2)).toEqual([
    {start:3,end:4,fill:"#FFFF00"}, {start:4,end:5,fill:"#00FF00"},
  ]);
  expect(label.style.typography.runs).toEqual([mark]);
});

test("SVG pictures preserve inherited fills and cubic handles and reject partial conversions", async () => {
  const box = { x: 10, y: 30, width: 200, height: 200 };
  const identity = { transformPoint: (point: DOMPointInit) => point } as DOMMatrix;
  const layers: Artwork[] = [];
  const paths = node("g", { fill: "#345" },
    node("path", { d: "M0 0 H1 V1 H0 Z" }),
    node("path", { fill: "#B9314F", d: "M0 0 C.25 0 .75 0 1 1 H0 Z" }));
  expect(await svgPaths(node("svg", {}, paths), box, identity, layers)).toBe(true);
  expect(layers.map(layer => layer.style?.fill)).toEqual(["#334455", "#B9314F"]);
  expect(layers[1].content).toMatchObject({ kind: "path", closed: true });
  if (layers[1].content.kind === "path") {
    expect(layers[1].content.nodes[0].handle).toEqual({ x: .25, y: 0 });
  }
  for (const extra of [node("defs", {}, node("style")), node("image"), node("path", { style: "fill:red" })]) {
    expect(await svgPaths(node("svg", {}, paths, extra), box, identity, [])).toBe(false);
  }
});

test("SVG even-odd fills inherit through groups while the stroke follows the original star", async () => {
  const layers: Artwork[] = [];
  const box = {x:0,y:0,width:100,height:100};
  const matrix = {a:.01,d:.01,b:0,c:0,transformPoint:({x,y}:DOMPoint)=>({x:x/100,y:y/100})} as DOMMatrix;
  const d = "M50 5L77 90L5 35L95 35L23 90Z";
  const group = node("g",{"fill-rule":"evenodd",fill:"#345"},
    node("path",{d,stroke:"#111"}), node("path",{d,style:"fill-rule:nonzero"}),
    node("path",{d:"M2 2H25V25H2ZM5 5H22V22H5ZM9 9H18V18H9Z"}));
  expect(await svgPaths(group,box,matrix,layers)).toBe(true);
  expect(layers.map(({content})=>content.kind === "path" && contours(content.nodes).map(loop=>loop.length)))
    .toEqual([[3,3,3,3,3],[5],[5],[4,4,4]]);
  expect(layers[1].style).toMatchObject({fill:"#00000000",stroke:"#111111",strokeWidth:1});
  expect(await svgPaths(node("path",{d,"fill-rule":"other"}),box,matrix,[])).toBe(false);
});

test("SVG nested clips preserve holes, remove hidden artwork and stop at the group boundary", async () => {
  const layers: Artwork[] = [];
  const box = {x:0,y:0,width:100,height:100};
  const matrix = {transformPoint:(p:DOMPoint)=>p} as DOMMatrix;
  const outer = node("clipPath",{id:"Outer"},node("rect",{x:".1",y:".1",width:".8",height:".8"}));
  const inner = node("clipPath",{"clip-rule":"evenodd",id:"Inner",clipPathUnits:"userSpaceOnUse"},
    node("path",{d:"M0 0H1V1H0ZM.4 .4H.6V.6H.4Z"}));
  const art = node("path",{d:"M-1 -1H2V2H-1Z",style:"clip-path:url('#Inner')"});
  const group = node("g",{"clip-path":"url(#Outer)"},art,node("rect",{width:".05",height:".05"}));
  const root = node("svg",{},node("defs",{},outer,inner),group,node("rect",{width:"1",height:"1"}));
  for (const element of [group,art]) {
    element.ownerDocument.getElementById = id => ({Outer:outer,Inner:inner}[id] as HTMLElement ?? null);
  }
  expect(await svgPaths(root,box,matrix,layers)).toBe(true);
  expect(layers).toHaveLength(2);
  const [clipped,sibling] = layers.map(layer=>layer.content);
  if (clipped.kind !== "path" || sibling.kind !== "path") throw Error("Expected editable shapes");
  expect(contours(clipped.nodes)).toHaveLength(2);
  expect(Math.min(...clipped.nodes.map(n=>n.x))).toBeCloseTo(.1);
  expect(Math.max(...clipped.nodes.map(n=>n.y))).toBeCloseTo(.9);
  expect(sibling.nodes[0]).toMatchObject({x:0,y:0});
  for (const ref of ["url(#unknown)","url(other.svg#Inner)","url(#Outer)"]) {
    outer.setAttribute("clipPathUnits","unknown");
    group.setAttribute("clip-path",ref);
    expect(await svgPaths(root,box,matrix,[])).toBe(false);
  }
});

// Support nested use translations and independent object-relative scales in Bun.
class SvgMatrix {
  constructor(readonly a=1, readonly d=1, readonly e=0, readonly f=0) {}
  translate(x:number,y:number) { return new SvgMatrix(this.a,this.d,this.e+x*this.a,this.f+y*this.d); }
  scale(x:number,y:number) { return new SvgMatrix(this.a*x,this.d*y,this.e,this.f); }
  transformPoint({x,y,w=1}: DOMPoint) { return {x:x*this.a+w*this.e,y:y*this.d+w*this.f}; }
}

test("group-relative clips use the combined uncut artwork before applying the parent transform", async () => {
  const original = globalThis.DOMMatrix;
  globalThis.DOMMatrix = SvgMatrix as unknown as typeof DOMMatrix;
  try {
    const mask = node("clipPath",{clipPathUnits:"objectBoundingBox"},node("rect",{x:".25",width:".5",height:"1"}));
    const group = node("g",{"clip-path":"url(#bound)"},
      node("rect",{x:"10",y:"15",width:"30",height:"25"}),
      node("rect",{x:"40",y:"15",width:"30",height:"25"}));
    group.ownerDocument.getElementById = () => mask as HTMLElement;
    const layers: Artwork[] = [];
    const matrix = new DOMMatrix().translate(.1,.2).scale(.01,.01);
    expect(await svgPaths(group,{x:0,y:0,width:100,height:100},matrix,layers)).toBe(true);
    expect(layers).toHaveLength(2);
    for (const [i,{content}] of layers.entries()) {
      if (content.kind !== "path") throw Error("Expected an editable rectangle");
      const x = content.nodes.map(n=>n.x);
      expect(Math.min(...x)).toBeCloseTo(.35+i*.15);
      expect(Math.max(...x)).toBeCloseTo(.50+i*.15);
    }
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis,"DOMMatrix");
  }
});

test("SVG clip siblings unite overlapping silhouettes, including local instances", async () => {
  const left = node("rect",{width:".5",height:"1"});
  const copy = node("use",{href:"#base",x:".25"});
  copy.ownerDocument.getElementById = () => left as HTMLElement;
  const mask = node("clipPath",{},left,copy,node("rect",{x:".9",width:".1",height:"1"}));
  const square = node("rect",{width:"1",height:"1","clip-path":"url(#mask)"});
  square.ownerDocument.getElementById = () => mask as HTMLElement;
  const matrix = new SvgMatrix() as unknown as DOMMatrix;
  const layers: Artwork[] = [];
  const box = {x:0,y:0,width:100,height:100};
  expect(await svgPaths(square,box,matrix,layers)).toBe(true);
  const path = layers[0].content;
  if (path.kind !== "path") throw Error("Expected editable silhouette");
  const widths = contours(path.nodes).map(loop=>Math.max(...loop.map(p=>p.x))-Math.min(...loop.map(p=>p.x)));
  expect(widths.sort((a,b)=>b-a)).toHaveLength(2);
  expect(widths[0]).toBeCloseTo(.75);
  expect(widths[1]).toBeCloseTo(.1);
  copy.ownerDocument.getElementById = () => copy as HTMLElement;
  expect(await svgPaths(square,box,matrix,[])).toBe(false);
});

test("SVG primitives share the picture coordinate system and clamp rounded corners", async () => {
  const box = { x: 20, y: 30, width: 500, height: 500 };
  const scale = { transformPoint: ({x, y}: DOMPoint) => ({x: x / 100, y: y / 100}) } as DOMMatrix;
  const layers: Artwork[] = [];
  const shapes = node("svg", {},
    node("rect", { x: "10px", y: "10", width: "80", height: "40", ry: "50" }),
    node("ellipse", { cx: "50", cy: "30", rx: "40", ry: "20" }),
    node("circle", { cx: "50", cy: "50", r: "30" }),
    node("rect", { width: "100", height: "100" }),
    node("polygon", { points: "10,20 40,50 50,10" }),
    node("polyline", { points: "10 20 40 50 50 10" }));
  expect(await svgPaths(shapes, box, scale, layers)).toBe(true);
  expect(layers).toHaveLength(6);
  for (const layer of layers) expect(layer).toMatchObject(box);
  const [rounded, ellipse] = layers.map(layer => layer.content);
  if (rounded.kind !== "path" || ellipse.kind !== "path") throw new Error("Expected editable paths");
  // Same geometry, distinct starting points for dashed strokes.
  expect(rounded.nodes).toEqual([ellipse.nodes[3], ...ellipse.nodes.slice(0, 3)]);
  expect(layers[4].content).toEqual(layers[5].content);
  const circle = layers[2].content;
  if (circle.kind !== "path") throw new Error("Expected an editable circle");
  expect(circle.nodes.map(k => [k.x,k.y])).toEqual([[.8,.5],[.5,.8],[.2,.5],[.5,.2]]);
  expect(await svgPaths(node("circle", {r:"30%"}), box, scale, [])).toBe(false);
  expect(await svgPaths(node("rect", {width:"1",height:"2",rx:"-1"}), box, scale, [])).toBe(false);
  expect(await svgPaths(node("polygon", {points:"0 0 1 2 3"}), box, scale, [])).toBe(false);
});

test("SVG percentages use each axis for positions and the normalized diagonal for strokes and radii", async () => {
  const paint = { ...svgDefaults, viewport: svgViewport(140,20) };
  const box = { x:0, y:0, width:140, height:20 };
  const matrix = { a:1/140, b:0, c:0, d:1/20, transformPoint: ({x,y}: DOMPoint) => ({x:x/140,y:y/20}) } as DOMMatrix;
  const layers: Artwork[] = [];
  const group = node("g", { stroke:"#123", "stroke-width":"1%" },
    node("line", { x1:"10%", y1:"25%", x2:"90%", y2:"75%" }),
    node("circle", { cx:"50%", cy:"50%", r:"7%" }));
  expect(await svgPaths(group, box, matrix, layers, [], paint)).toBe(true);
  expect(layers[0].style?.strokeWidth).toBeCloseTo(1);
  expect(layers[0].content).toMatchObject({ nodes:[{x:.1,y:.25},{x:.9,y:.75}] });
  const circle = layers[1].content;
  if (circle.kind !== "path") throw new Error("Expected editable circle");
  expect(circle.nodes[0].x).toBeCloseTo(.55);
  expect(circle.nodes[1].y).toBeCloseTo(.85);
  expect(applyPaint(paint,"stroke-dasharray","4% 3px")).toBe(true);
  expect(applyPaint(paint,"stroke-dashoffset","-2%")).toBe(true);
  expect(paint.pattern[0]).toBeCloseTo(4);
  expect(paint.offset).toBeCloseTo(-2);
  const label = Object.assign(node("text",{x:"50%",y:"25%",dx:"10%",dy:"-5%"}),{childNodes:[]});
  const lines: Parameters<typeof readSvgRuns>[2] = [];
  expect(readSvgRuns(label,paint,lines,{active:new Set(),remaining:10,characters:100})).toBe(true);
  expect(lines[0].point).toEqual({x:84,y:4});
});

test("SVG strokes keep open endpoints and separate the fill of an open cubic", async () => {
  const box = { x: 20, y: 30, width: 200, height: 200 };
  const matrix = { a: .01, b: 0, c: 0, d: .01, transformPoint: ({x, y}: DOMPoint) => ({x: x / 100, y: y / 100}) } as DOMMatrix;
  const layers: Artwork[] = [];
  const group = node("g", { stroke: "#345", "stroke-width": "2px" },
    node("line", { x1:"10", x2:"90", y1:"20", y2:"50" }),
    node("path", { d: "M10 50 C20 10 80 10 90 50", fill: "#fff", "stroke-linecap": "round" }));
  expect(await svgPaths(group, box, matrix, layers)).toBe(true);
  expect(layers).toHaveLength(3);
  expect(layers[0].style).toMatchObject({ stroke:"#334455", strokeWidth:4, startCap:"flat", endCap:"flat" });
  expect(layers[0].content).toMatchObject({ closed:false, nodes:[{x:.1,y:.2},{x:.9,y:.5}] });
  expect(layers[1].style).toMatchObject({ fill:"#FFFFFF", strokeWidth:0 });
  expect(layers[1].content).toMatchObject({ closed:true });
  expect(layers[2].style).toMatchObject({ fill:"#00000000", strokeWidth:4, endCap:"round" });
  expect(layers[2].content).toMatchObject({ closed:false });
  const ring = node("circle", { cx:"50", cy:"50", r:"20", fill:"none", stroke:"#345" });
  expect(await svgPaths(ring, box, matrix, layers)).toBe(true);
  expect(layers[3].style?.startCap).toBeUndefined();
  expect(layers[3].style?.endCap).toBeUndefined();
  expect(await svgPaths(node("line", { stroke:"#345", "stroke-width":"5%" }), box, matrix, [])).toBe(false);
});

test("SVG inline paint wins over attributes, inherits opacity and can clear parent dashes", async () => {
  const box = { x: 0, y: 0, width: 100, height: 100 };
  const matrix = { a: 1, b: 0, c: 0, d: 1, transformPoint: (point: DOMPointInit) => point } as DOMMatrix;
  const layers: Artwork[] = [];
  const group = node("g", { style: "stroke: #123; stroke-opacity:50%; stroke-dasharray:3 2", stroke:"#FFF" },
    node("line", { x2:"1", "stroke-dasharray":"none" }),
    node("line", { y2:"1", style:"stroke-dasharray:0, 0; stroke: #f008" }),
    node("rect", { width:"1", height:"1", style:"stroke:none; fill-opacity:0.25; fill:#123456" }));
  expect(await svgPaths(group, box, matrix, layers)).toBe(true);
  expect(layers[0].style).toMatchObject({ stroke:"#11223380", strokeWidth:100 });
  expect(layers[1].style?.stroke).toBe("#FF000044");
  expect(layers[2].style?.fill).toBe("#12345640");
  const paint = { ...svgDefaults };
  expect(applyPaint(paint, "stroke-dasharray", "6px, 2 3")).toBe(true);
  expect(applyPaint(paint, "stroke-dashoffset", "-1px")).toBe(true);
  expect(paint.pattern).toEqual([6, 2, 3]);
  expect(paint.offset).toBe(-1);
  expect(applyPaint(paint, "stroke-dasharray", "6 -2")).toBe(false);
  expect(applyPaint(paint, "stroke-dasharray", "5% 2")).toBe(false);
  expect(await svgPaths(node("path", { style:"filter:url(#a)", d:"M0 0H1V1Z" }), box, matrix, [])).toBe(false);
});

test("target-size builds stay visible and keep child timing on the ordinary scale track", () => {
  const slide = page("s", ["a", "b"]);
  const data = structuredClone(emptyAnimation);
  const timing = node("timing", {},
    node("cTn", { nodeType:"clickEffect", presetClass:"emph", presetID:"6" },
      node("animScale", {}, node("cBhvr", {}, node("cTn",{dur:"500"}), node("spTgt",{spid:"a"})),
        node("by",{x:"150000",y:"200000"}))),
    node("cTn", { nodeType:"clickEffect", presetClass:"emph", presetID:"6" },
      node("stCondLst", {}, node("cond",{delay:"100"})),
      node("animScale", {}, node("cBhvr", {},
        node("cTn",{dur:"200",decel:"100000",autoRev:"1",repeatCount:"2000"},
          node("stCondLst",{},node("cond",{delay:"600"}))), node("spTgt",{spid:"a"})),
        node("from",{x:"150000",y:"200000"}), node("to",{x:"80%",y:"100000"}))),
    node("cTn", { nodeType:"withEffect", presetClass:"emph", presetID:"8" },
      node("animRot", {by:"5400000"}, node("cBhvr",{},node("cTn",{dur:"400"}),node("spTgt",{spid:"b"})))),
    node("cTn", { nodeType:"clickEffect", presetClass:"emph", presetID:"6" },
      node("animScale", {}, node("cBhvr", {}, node("cTn",{dur:"300"}), node("spTgt",{spid:"a"})),
        node("by",{x:"200%",y:"50%"}))));
  builds(data,slide,timing);
  expect(data.transitions.s?.changes.a?.show).toBeUndefined();
  const [first,second,third] = data.sequences.s.map(frame => data.transitions[frame.id]);
  expect(first.changes.a.stretch).toEqual([1.5,2]);
  expect(second.changes.a).toMatchObject({ x:10, y:0, width:80, height:40, stretch:[.8,1],
    timing:{offset:.7, duration:.8, autoReverse:true, cycles:2, ease:"smooth", ramp:[0,1]} });
  expect(playbackDuration(second)).toBeCloseTo(1.5);
  for (const [time, progress] of [[.4,0],[.8,.8125],[.9,1],[1.1,0],[1.3,1],[1.5,0]])
    expect(linkProgress(second.changes.a.timing,time/1.5,1.5)).toBeCloseTo(progress);
  expect(third.changes.a.stretch).toEqual([3,1]);

  // An absolute size refers to the original graphic, including any
  // horizontal scaling already applied to the letters inside it.
  const stretched = page("s", ["a", "b"]);
  stretched.sheet.items[0].stretch = [1.75, 1];
  const scaled = structuredClone(emptyAnimation);
  builds(scaled, stretched, timing);
  expect(stretched.sheet.items[0].stretch).toBeUndefined();
  expect(scaled.transitions.s.changes.a).toEqual({ stretch: [1.75, 1] });
  const changes = scaled.sequences.s.map(frame => scaled.transitions[frame.id].changes.a);
  expect(changes[0].stretch).toEqual([2.625, 2]);
  expect(changes[1].width).toBeCloseTo(80);
  expect(changes[1].stretch?.[0]).toBeCloseTo(1.4);
  expect(changes[2].stretch).toEqual([5.25, 1]);
});

test("local paint, opacity and filter clocks share the click and survive retiming", () => {
  for (const effect of [{hue:120}, {temporaryOpacity:.4}, {show:true,filter:"fade"}]) {
    const slide = page("s", ["9", "8"]);
    const root = node("sld");
    writeBuilds(root, [{automatic:false, delay:100, effects:[
      {target:"9",period:250,...effect}, {target:"8",period:300,spin:5400000},
    ]}], new Map([["9",9],["8",8]]));
    const action = Array.from(root.getElementsByTagNameNS("*","cTn")).find(n => n.hasAttribute("presetID"))!;
    for (const behavior of Array.from(action.getElementsByTagNameNS("*","cBhvr"))) {
      const clock = behavior.getElementsByTagNameNS("*","cTn")[0];
      if (clock.getAttribute("dur") === "1") continue;
      clock.setAttribute("decel","100000");
      clock.setAttribute("repeatCount","2000");
      clock.setAttribute("autoRev","1");
      clock.append(node("stCondLst",{},node("cond",{delay:"500"})));
    }
    const data = structuredClone(emptyAnimation);
    const effects = builds(data,slide,root);
    const [frame] = data.sequences.s;
    expect(frame.delay).toBe(.1);
    const track = data.transitions[frame.id].changes["9"].timing!;
    expect(track).toMatchObject({offset:.5,duration:1,cycles:2,autoReverse:true,ease:"smooth",ramp:[0,1]});
    expect(linkProgress(track,.5,1.5)).toBeCloseTo(1);
    const next = structuredClone(data);
    const changed = next.transitions[frame.id].changes["9"].timing!;
    Object.assign(changed,{duration:1.8,cycles:3,ramp:[.2,.3]});
    if ("filter" in effect) changed.offset = .2;
    const edits = timingEdits(data,next,{s:{part:"slide",shape:"",effects}})!;
    expect(writeTiming(root,edits.get("slide")!)).toBe(true);
    const copy = structuredClone(emptyAnimation);
    builds(copy,slide,root);
    expect(copy.transitions[copy.sequences.s[0].id].changes["9"].timing).toEqual(changed);
  }
});

test("retiming a transform replaces its local delay, ramp and cycles exactly once", () => {
  const slide = page("s", ["9"]);
  const xml = node("sld", {}, node("cTn", {id:"3", nodeType:"clickEffect", presetClass:"emph", presetID:"6"},
    node("stCondLst", {}, node("cond", {delay:"100"})),
    node("animScale", {}, node("cBhvr", {},
      node("cTn", {id:"4",dur:"200",autoRev:"1",repeatCount:"2000",decel:"100000"},
        node("stCondLst", {}, node("cond", {delay:"600"}))), node("spTgt", {spid:"9"})),
      node("to", {x:"80000", y:"100000"}))));
  const timing = {duration:.9, ease:"linear" as const, cycles:3};
  expect(writeTiming(xml, {effects:new Map([["3", {delay:.4, timing}]])})).toBe(true);
  const data = structuredClone(emptyAnimation);
  builds(data, slide, xml);
  const [frame] = data.sequences.s;
  expect(frame.delay).toBe(.4);
  expect(data.transitions[frame.id].changes["9"].timing).toEqual(timing);
});

test("point moves chain from the prior pose and keep explicit starts editable", () => {
  const data = structuredClone(emptyAnimation);
  const slide = page("slide", ["a"]);
  Object.assign(slide.sheet, { width: 800, height: 400 });
  Object.assign(slide.sheet.items[0], { x: 100, y: 200 });
  const moves = [
    [node("by", {x:"25000", y:"-10%"})],
    [node("by", {x:"-12500", y:"20000"})],
    [node("to", {x:"0", y:"25%"})],
    [node("from", {x:"10%", y:"0"}), node("by", {x:"20%", y:"25%"})],
    [node("to", {x:"30%", y:"25%"})],
  ];
  builds(data, slide, node("timing", {}, ...moves.map(points =>
    node("cTn", {nodeType:"clickEffect", presetClass:"path"}, node("animMotion", {origin:"layout"},
      node("cBhvr", {}, node("cTn", {dur:"500"}), node("spTgt", {spid:"a"})), ...points)))));
  const changes = data.sequences.slide.map(f => data.transitions[f.id].changes.a);
  expect(changes.map(c => [c.x,c.y])).toEqual([[300,160],[200,240],[100,300],[340,300],[340,300]]);
  expect(changes[4].timing?.duration).toBe(.5);
  expect(motionOffset(changes[4].motion!, .5, "x")).toBe(0);
  const { nodes } = motionPath({x:100,y:300}, {x:340,y:300}, changes[3].motion);
  expect(nodes[0]).toMatchObject({x:180,y:200});
  expect(nodes[1]).toMatchObject({x:340,y:300});
  expect(motionOffset(changes[1].motion!, .5, "x")).toBeCloseTo(0);
  expect(motionOffset(changes[3].motion!, .5, "y")).toBeCloseTo(-50);
});

test("a group spins about its moving center in either effect order, including reversal", () => {
  for (const spinFirst of [false,true]) for (const reverse of ["spin","move","neither"]) {
    const slide = page("s", ["a","b"]);
    Object.assign(slide.sheet, {width:800,height:400});
    const items = slide.sheet.items;
    items[1].x = 300;
    items.forEach(item => item.groups = ["g"]);
    slide.drawing.targets.set("7",items);
    const data = structuredClone(emptyAnimation);
    const effects = [true,false].map(first => {
      const spin = first === spinFirst;
      return node("cTn", {nodeType:first ? "clickEffect" : "withEffect",presetClass:spin ? "emph" : "path",
        autoRev:reverse === (spin ? "spin" : "move") ? "1" : "0"},
        node(spin ? "animRot" : "animMotion", spin ? {by:"10800000"} : {path:"M 0 0 L .25 0 E"},
          node("cBhvr", {}, node("cTn", {dur:spin ? "1000" : "500"}), node("spTgt", {spid:"7"}))));
    });
    builds(data, slide, node("timing", {}, ...effects));
    const step = data.transitions[data.sequences.s[0].id];
    const objects = Object.fromEntries(items.map(item => [item.id, {...item,parent:"s"}]));
    expect(step.changes.a.x).toBeCloseTo(500);
    const span = playbackDuration(step);
    const mid = groupCenters(objects, step, .5/span, span);
    expect(mid.get("a")?.x).toBeCloseTo(400);
    expect(mid.get("a")?.y).toBeCloseTo(-130);
    expect(mid.get("b")?.y).toBeCloseTo(170);
    if (reverse !== "neither") {
      const end = groupCenters(objects, step, 1, span);
      expect(end.get("a")?.x).toBeCloseTo(reverse === "spin" ? 250 : 350);
    }
    step.changes.b.motion = {x:100, y:100};
    expect(groupCenters(objects, step, .5/span, span).size).toBe(0);
  }
});

test("editing fitted text keeps the reduced spacing after removing AutoFit", () => {
  for (const reduction of ["20000", "20.000%"]) {
    const fit = node("normAutofit", {fontScale:"92.000%", lnSpcReduction:reduction});
    const settings = node("bodyPr", {}, fit);
    fit.replaceWith = replacement => { settings.removeChild(fit); settings.append(replacement as Element); };
    const spacing = node("spcPct", {val:"100000"});
    const run = node("r", {}, node("t"));
    const paragraph = node("p", {}, node("pPr", {}, node("lnSpc", {}, spacing)), run);
    run.before = piece => paragraph.insertBefore(piece as Element, run);
    run.remove = () => { paragraph.removeChild(run); };
    const shape = node("sp", {}, node("spPr"), node("txBody", {}, settings, paragraph));
    const type = {...defaultType, lineHeight:96, size:46};
    expect(writeShape(shape, {text:"Edited",lettering:{type,previous:type,scale:2/12700,fill:"#000000"}})).toBe(true);
    expect(settings.children[0].localName).toBe("noAutofit");
    expect(spacing.getAttribute("val")).toBe("80000");
    expect(paragraph.getElementsByTagNameNS("*","rPr")[0].getAttribute("sz")).toBe("2300");
  }
});

test("local SVG instances keep their own paint and translated geometry without drawing definitions", async () => {
  const box = { x:0, y:0, width:200, height:200 };
  const matrix = new SvgMatrix(.01,.01) as unknown as DOMMatrix;
  const layers: Artwork[] = [];
  const triangle = node("g", {id:"tick"}, node("path", {d:"M0 0H10V10Z"}));
  const left = node("use", {href:"#tick", x:"10", y:"25", fill:"#123"});
  const right = node("use", {"xlink:href":"#tick", x:"70", y:"25", fill:"#456"});
  const root = node("svg", {}, node("defs", {}, triangle), left, right);
  for (const instance of [left,right]) {
    instance.ownerDocument.getElementById = id => id === "tick" ? triangle as HTMLElement : null;
  }
  expect(await svgPaths(root,box,matrix,layers)).toBe(true);
  expect(layers.map(l => l.style?.fill)).toEqual(["#112233","#445566"]);
  expect(layers[0].content).toMatchObject({nodes:[{x:.1,y:.25},{x:.2,y:.25},{x:.2,y:.35}]});
  expect(layers[1].content).toMatchObject({nodes:[{x:70*.01,y:.25},{x:.8,y:.25},{x:.8,y:.35}]});
  for (const href of ["#missing","external.svg#tick","#tick"]) {
    left.setAttribute("href",href);
    if (href === "#tick") triangle.append(left);
    expect(await svgPaths(root,box,matrix,[])).toBe(false);
  }
});

test("picture opacity combines fixed percentages and resets cleanly on export", async () => {
  const box = {x:0,y:0,width:100,height:100};
  const pictures = {save:async (path:string) => ({src:path})};
  const links = new Map([["img","picture.png"]]);
  const ext = node("extLst");
  const image = node("blip", {"r:embed":"img"}, node("alphaModFix",{amt:"50%"}), node("alphaModFix",{amt:"80000"}), ext);
  const fill = node("blipFill", {}, image);
  expect((await pictureLayer(fill, box, links, pictures))?.opacity).toBeCloseTo(.4);
  for (const opacity of [.25,0,1]) {
    setPictureOpacity(image, opacity);
    expect((await pictureLayer(fill, box, links, pictures))?.opacity).toBe(opacity);
    expect(Array.from(image.children).at(-1)).toBe(ext);
    expect(image.children.length).toBe(opacity === 1 ? 1 : 2);
  }
});

test("SVG opacity composes once across nested groups and preserves independent fill alpha", async () => {
  const box = {x:0,y:0,width:100,height:100};
  const matrix = {transformPoint: (p:DOMPoint) => p} as DOMMatrix;
  const layers: Artwork[] = [];
  const group = node("g", {opacity:"50%"},
    node("rect", {width:".2",height:"1",opacity:".1",style:"opacity: .8; fill-opacity: .5"}),
    node("g", {opacity:".25"}, node("path",{d:"M.6 0H1V1Z"})));
  expect(await svgPaths(group,box,matrix,layers)).toBe(true);
  expect(layers.map(l => l.opacity)).toEqual([.4,.125]);
  expect(layers[0].style?.fill).toBe("#00000080");
  group.append(node("rect", {width:"1",height:".5"}));
  expect(await svgPaths(group,box,matrix,[])).toBe(false);
});

test("an empty SVG border and its label can fade together until their ink overlaps", async () => {
  const box = { x: 1200, y: 240, width: 500, height: 500 };
  const matrix = { a: .002, d: .002, b: 0, c: 0, transformPoint: (p: DOMPoint) => ({ x: p.x/500, y: p.y/500 }) } as DOMMatrix;
  const layers: Artwork[] = [];
  const border = node("rect", { x: "20", y: "20", width: "460", height: "460",
    fill: "none", stroke: "#777", "stroke-width": "4" });
  expect(await svgPaths(border, box, matrix, layers)).toBe(true);
  const label: Artwork = { x: 1204, y: 440, width: 60, height: 20, rotation: 90,
    opacity: .5, content: { kind: "text", text: "West" } };
  layers.push(label);
  expect(applySvgOpacity(layers, 0, .6)).toBe(true);
  expect(layers.map(l => l.opacity)).toEqual([.6, .3]);
  label.x -= 3;
  expect(applySvgOpacity(layers, 0, .5)).toBe(false);
  expect(layers.map(l => l.opacity)).toEqual([.6, .3]);
  label.x = 1300;
  layers[0].style!.fill = "#FFFFFF";
  expect(applySvgOpacity(layers, 0, .5)).toBe(false);
  layers[0].opacity = 0;
  expect(applySvgOpacity(layers, 0, .5)).toBe(true);
  expect(layers.map(l => l.opacity)).toEqual([0, .15]);
});

test("translucent SVG paths respect holes and enclosed islands", async () => {
  const box = { x: 20, y: 30, width: 200, height: 100 };
  const matrix = { transformPoint: (p: DOMPoint) => p } as DOMMatrix;
  const layers: Artwork[] = [];
  const label: Artwork = { x: 70, y: 60, width: 95, height: 32, content: { kind: "text", text: "Center" } };
  const ring = "M0 0H1V1H0Z M.2 .2V.8H.8V.2Z";
  for (const island of ["", " M.4 .4h.1v.1h-.1Z"]) {
    layers.length = 0;
    expect(await svgPaths(node("path", { d: ring + island }), box, matrix, layers)).toBe(true);
    expect(applySvgOpacity([...layers, { ...label }], 0, .75)).toBe(!island);
  }
});

test("SVG line spacing stays out of opacity checks while scaled span strokes count", () => {
  const matrix = { a: .01, d: .005, b: 0, c: 0, transformPoint: () => ({ x: .2, y: .5 }) } as unknown as DOMMatrix;
  const span = { start: 1, end: 2, paint: { ...svgDefaults, stroke: "#369", width: 4, fontSize: 20 } };
  const label = svgText("AB", { x: 0, y: 0 }, matrix, { x: 100, y: 20, width: 200, height: 200 },
    svgDefaults, [span], [], () => ({ width: 30, height: 42, baseline: 25 }))!;
  expect(labelBounds(label)).toEqual({ x: 136, y: 93, width: 72, height: 46 });
  const ink = labelBounds(label, type => ({
    width: 12, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 12,
    actualBoundingBoxAscent: type.size === 20 ? 16 : 12, actualBoundingBoxDescent: 3,
  } as TextMetrics));
  expect(ink).toEqual({ x: 136, y: 101, width: 72, height: 25 });
});

test("SVG currentColor resolves at the painted shape after inline and inherited colors", async () => {
  const layers: Artwork[] = [];
  const box = {x:0,y:0,width:100,height:100};
  const matrix = {a:1,b:0,c:0,d:1,transformPoint:(p:DOMPoint) => p} as DOMMatrix;
  const group = node("g", {color:"#123",fill:"currentColor"},
    node("path",{d:"M0 0H1V1Z"}),
    node("path",{d:"M0 0H1V1Z",color:"#fff",style:"color:#345; fill-opacity:50%"}),
    node("line",{x2:"1",stroke:"currentColor",color:"#456"}),
    node("path",{d:"M0 0H1V1Z"}));
  expect(await svgPaths(group,box,matrix,layers)).toBe(true);
  expect(layers.map(l => l.style?.fill)).toEqual(["#112233","#33445580","#00000000","#112233"]);
  expect(layers[2].style?.stroke).toBe("#445566");
});

test("inset pictures rotate and flip about the source frame and retain margins after resizing", async () => {
  const theme = node("theme"), master = node("master");
  const drawing = new Drawing(theme, master, node("layout"), new Palette(theme, master),
    {save: async src => ({src})}, new Map([["photo","photo.png"]]), 1);
  const matrix = {a:1,b:0,c:0,d:1,transformPoint: (p:DOMPoint) => p} as DOMMatrix;
  for (const flipH of ["0", "1"]) {
    const transform = node("xfrm", {rot:"5400000", flipH},
      node("off", {x:"100",y:"200"}), node("ext",{cx:"200",cy:"100"}));
    const picture = node("pic", {}, node("cNvPr",{id:"2"}),
      node("blipFill", {}, node("blip",{"r:embed":"photo"}),
        node("stretch",{},node("fillRect",{l:"25%",b:"20%"}))),
      node("spPr",{},transform));
    const [art] = await drawing.layers(node("spTree",{},picture),matrix);
    const direction = flipH === "1" ? -1 : 1;
    expect(art).toMatchObject({x:135, y:210+25*direction, width:150,height:80,rotation:90});
    const before = {...art,parent:"s"};
    const after = {...before,x:70,y:170+50*direction,width:300,height:160};
    const space = drawing.spaces.get(art.id)!;
    expect(placement(space,before,after)).toEqual({x:0,y:150,width:400,height:200,rotation:5400000});
    const flipped = {...before,content:{kind:"image" as const,src:"photo.png",mirror:[flipH==="0",false] as [boolean,boolean]}};
    expect(placement(space,before,flipped)).toMatchObject({x:100,y:200+50*direction});
  }
});

test("turning a picture within a horizontally stretched group retains its source extent", () => {
  const space: Space = {x:0,y:0,width:200,height:100,rotation:0,axes:[2,0,0,1]};
  const before = {parent:"slide",x:0,y:0,width:400,height:100,content:{kind:"image" as const,src:"photo.png"}};
  const content = {...before.content,transpose:true,mirror:[true,false] as [boolean,boolean]};
  const after = {...before,content,x:150,y:-150,width:100,height:400};
  expect(picturePlacement(placement(space,before,after),content)).toEqual({
    box:{x:0,y:0,width:200,height:100,rotation:5400000},pictureAxes:[false,false],
  });
});

test("parallel entrance and exit axes inherit their shared action timing once", () => {
  for (const show of [true, false]) for (const effect of [
    { flight: 8 }, { zoom: "zoomFade" }, { zoom: "zoomCenter" },
    { preset: "peekLeft" }, { preset: "spiral" }, { preset: "stretchHorizontal" },
  ]) {
    const slide = page("s", ["9", "8"]);
    const root = node("sld");
    const ids = new Map([["9",9],["8",8]]);
    writeBuilds(root, [{ automatic:false, delay:100, effects:[
      { target:"9", period:250, show, ...effect }, { target:"8", period:300, spin:5400000 },
    ] }], ids);
    let axis = 0;
    for (const tag of ["anim", "animEffect"]) for (const action of root.getElementsByTagNameNS("*",tag)) {
      const clock = action.getElementsByTagNameNS("*","cTn")[0];
      const alternate = axis++ % 2 === 1;
      clock.setAttribute("decel",alternate ? "100%" : "100000");
      if (alternate) clock.setAttribute("repeatDur","1000");
      else clock.setAttribute("repeatCount","2000");
      clock.setAttribute("autoRev",alternate ? "true" : "1");
      clock.append(node("stCondLst",{},node("cond",{delay:"500"})));
    }
    const data = structuredClone(emptyAnimation);
    builds(data,slide,root);
    const [frame] = data.sequences.s;
    expect(frame.delay).toBe(.1);
    const step = data.transitions[frame.id];
    const track = step.changes["9"].timing!;
    expect(track).toMatchObject({offset:.5,duration:1,cycles:2,autoReverse:true,ease:"smooth",ramp:[0,1]});
    expect(playbackDuration(step)).toBeCloseTo(1.5);
    for (const [time, fraction] of [[.4,0],[.75,1],[1,0],[1.25,1],[1.5,0]])
      expect(linkProgress(track,time/1.5,1.5)).toBeCloseTo(fraction);
    const rebuilt = node("sld");
    writeBuilds(rebuilt,nativeBuilds(data,"s",[{id:"s",x:0,y:0,width:1920,height:1080},...slide.sheet.items])!,ids);
    const copy = structuredClone(emptyAnimation);
    builds(copy,slide,rebuilt);
    expect(copy.transitions[copy.sequences.s[0].id].changes["9"]).toEqual(step.changes["9"]);
  }
});

test("a shorter emphasis keeps its own offset and duration during a move", () => {
  const slide = page("s", ["9"]);
  Object.assign(slide.sheet, { width:1000, height:500 });
  const initial = [{ ...slide.sheet, x:0, y:0 }, ...slide.sheet.items];
  const move = { target:"9", path:"M 0 0 L 0.1 0.2 E", period:1000 };
  const ids = new Map([["9",9]]);
  for (const marker of [{hue:120}, {temporaryOpacity:.4}, {blinks:2,period:200}]) {
    const effect = {target:"9",offset:.2,period:400,...marker};
    for (const effects of [[move,effect],[effect,move]]) {
      const root = node("sld");
      writeBuilds(root,[{delay:0,automatic:false,effects}],ids);
      const data = structuredClone(emptyAnimation);
      builds(data,slide,root);
      expect(data.sequences.s).toHaveLength(1);
      const patch = data.transitions[data.sequences.s[0].id].changes["9"];
      expect(patch.timing).toEqual({ease:"linear",duration:1});
      expect(patch.emphasisTiming).toMatchObject({offset:.2,duration:.4});
      const saved = nativeBuilds(data,"s",initial)!;
      expect(saved[0].effects[0]).toMatchObject(effect);
      const rebuilt = node("sld");
      writeBuilds(rebuilt,saved,ids);
      const copy = structuredClone(emptyAnimation);
      builds(copy,slide,rebuilt);
      expect(copy.transitions[copy.sequences.s[0].id].changes["9"]).toEqual(patch);
    }
  }
});

test("fractional repeat limits hold a partial spin and growth before the next click", () => {
  const slide = page("s", ["9","8"]);
  const initial = [{id:"s",x:0,y:0,width:1920,height:1080}, ...slide.sheet.items];
  const ids = new Map([["9",9],["8",8]]);
  const root = node("sld");
  const effects = [{target:"9",period:400,spin:5400000}, {target:"8",period:400,grow:[2,2] as [number,number]}];
  writeBuilds(root, [
    {automatic:false,delay:0,effects:effects.map(e => ({ ...e, autoReverse:true }))},
    {automatic:false,delay:0,effects},
  ], ids);
  const owners = Array.from(root.getElementsByTagNameNS("*","cTn")).filter(n => n.hasAttribute("presetID"));
  owners[0].setAttribute("repeatDur","1400");
  owners[1].setAttribute("repeatCount","1750");
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const [first,next] = data.sequences.s.map(f => data.transitions[f.id]);
  const spin = first.changes["9"].timing!;
  expect(spin).toMatchObject({cycles:1.75,duration:1.4,autoReverse:true});
  expect(first.changes["8"].timing).toMatchObject({cycles:1.75,duration:1.4,autoReverse:true});
  for (let i = 0; i <= 120; i++) {
    const phase = Math.min(84,i) % 48 / 48;
    expect(linkProgress(spin,i/120,2)).toBeCloseTo(2*Math.min(phase,1-phase));
  }
  expect(linkProgress(spin, .8 / 1.4, 1.4)).toBe(0);
  expect(linkProgress(spin, .4 / 1.4, 1.4)).toBe(1);
  expect(next.changes["9"].rotation).toBe(135);
  expect(next.changes["8"].width).toBe(300);
  const saved = nativeBuilds(data,"s",initial)!;
  for (const effect of effects) expect(saved[1].effects.find(e => e.target === effect.target)).toMatchObject(effect);
  const rebuilt = node("sld");
  writeBuilds(rebuilt,saved,ids);
  const copy = structuredClone(emptyAnimation);
  builds(copy,slide,rebuilt);
  expect(copy.sequences.s.map(f => copy.transitions[f.id])).toEqual([first,next]);
});

test("repeat-duration limits on actions and effects survive retiming and another import", () => {
  const slide = page("s", ["9"]);
  for (const effect of [{ spin:5400000 }, { show:true, filter:"fade" }]) {
    const root = node("sld");
    writeBuilds(root, [{automatic:false, delay:0, effects:[
      {target:"9",period:250,...effect},
    ]}], new Map([["9",9]]));
    const owner = Array.from(root.getElementsByTagNameNS("*","cTn")).find(n => n.hasAttribute("presetID"))!;
    const action = Array.from(owner.getElementsByTagNameNS("*","cTn")).find(n => n.getAttribute("dur") === "250")!;
    action.setAttribute("autoRev","1");
    action.setAttribute("repeatDur","1000");
    action.setAttribute("spd","200%");
    owner.setAttribute("repeatDur","1500");
    owner.setAttribute("repeatCount","2000");
    const data = structuredClone(emptyAnimation);
    const effects = builds(data, slide, root);
    const [frame] = data.sequences.s;
    const timing = data.transitions[frame.id].changes["9"].timing!;
    expect(timing).toMatchObject({duration:1, cycles:4, autoReverse:true});
    for (let i = 0; i <= 60; i++) {
      const phase = (i % 15) / 15;
      expect(linkProgress(timing,i/60,1)).toBeCloseTo(2 * Math.min(phase, 1-phase));
    }
    const next = structuredClone(data);
    const revised = next.transitions[frame.id].changes["9"].timing!;
    revised.duration = 2;
    const edits = timingEdits(data,next,{s:{part:"slide",shape:"",effects}})!;
    expect(writeTiming(root, edits.get("slide")!)).toBe(true);
    expect([owner,action].map(n => n.hasAttribute("repeatDur"))).toEqual([false,false]);
    const copy = structuredClone(emptyAnimation);
    builds(copy,slide,root);
    expect(copy.transitions[copy.sequences.s[0].id].changes["9"].timing).toEqual(revised);
  }
});

test("nested animation speeds scale local starts and cycles once across PowerPoint edits", () => {
  const slide = page("s", ["9", "8"]);
  for (const effect of [{blinks:2}, {spin:5400000,cycles:2}, {show:true,filter:"fade",cycles:2}]) {
    const root = node("sld");
    writeBuilds(root, [{automatic:false, delay:100, effects:[
      {target:"9",period:300,...effect}, {target:"8",period:500,spin:5400000},
    ]}], new Map([["9",9],["8",8]]));
    const owner = Array.from(root.getElementsByTagNameNS("*","cTn")).find(n => n.hasAttribute("presetID"))!;
    owner.setAttribute("spd","200%");
    const action = Array.from(owner.getElementsByTagNameNS("*","cTn")).find(n => n.getAttribute("dur") === "300")!;
    action.setAttribute("spd","150000");
    action.append(node("stCondLst",{},node("cond",{delay:"500"})));
    const original = structuredClone(emptyAnimation);
    const effects = builds(original, slide, root);
    const [frame] = original.sequences.s;
    expect(frame.delay).toBe(.1);
    const timing = original.transitions[frame.id].changes["9"].timing!;
    expect(timing).toMatchObject({offset:.25,duration:.2});
    const next = structuredClone(original);
    const revised = next.transitions[frame.id].changes["9"].timing!;
    revised.duration = 1.2;
    const edits = timingEdits(original,next,{s:{part:"slide",shape:"",effects}})!;
    expect(writeTiming(root, edits.get("slide")!)).toBe(true);
    const copy = structuredClone(emptyAnimation);
    builds(copy, slide, root);
    expect(copy.transitions[copy.sequences.s[0].id].changes["9"].timing).toEqual(revised);
  }
});

test("a standalone Appear command keeps its local delay without acquiring a fade", () => {
  const root = node("sld");
  writeBuilds(root, [{automatic:false, delay:100, effects:[
    {target:"9",period:1,show:true,filter:"instant"},
  ]}], new Map([["9",9]]));
  const [action] = root.getElementsByTagNameNS("*","set");
  action.getElementsByTagNameNS("*","cond")[0].setAttribute("delay","350");
  action.getElementsByTagNameNS("*","cTn")[0].setAttribute("spd","50%");
  const data = structuredClone(emptyAnimation);
  builds(data, page("s",["9"]), root);
  const [frame] = data.sequences.s;
  expect(frame.delay).toBe(.45);
  expect(data.transitions[frame.id].changes["9"].timing?.ease).toBe("cut");
});

import { svgGradient } from "../src/api/import/svg-gradient";

test("SVG gradient fills keep local IDs, stop alpha and user-space clipping on editable paths", async () => {
  const original = globalThis.DOMMatrix;
  class Identity {
    a = 1; b = 0; c = 0; d = 1;
    transformPoint(p: DOMPointInit) { return p; }
    inverse() { return this; }
  }
  globalThis.DOMMatrix = Identity as unknown as typeof DOMMatrix;
  try {
    const matrix = new DOMMatrix();
    const radial = node("radialGradient", {cx:"30%",cy:".6",r:".4"},
      node("stop", {"stop-color":"#3E7CB1","stop-opacity":"0"}),
      node("stop", {offset:"50%",style:"stop-color:#345; stop-opacity:50%"}),
      node("stop", {offset:"1","stop-color":"#fff"}));
    const path = node("path", {d:"M0 0H1V1H0Z", fill:"url(#Sky)", "fill-opacity":".5"});
    path.ownerDocument.getElementById = id => id === "Sky" ? radial as HTMLElement : null;
    const layers: Artwork[] = [];
    expect(await svgPaths(path, {x:0,y:0,width:100,height:100}, matrix, layers)).toBe(true);
    expect(layers[0].content.kind).toBe("path");
    expect(layers[0].style).toMatchObject({ fill:"#3E7CB100", gradient:{
      kind:"radial", color:"#FFFFFF80", ellipse:[.3,.6,.4,.4], stops:[{offset:.5,color:"#33445540"}],
    }});
    radial.setAttribute("fx","15%");
    radial.setAttribute("fr","10%");
    const shifted: Artwork[] = [];
    expect(await svgPaths(path, {x:0,y:0,width:100,height:100}, matrix, shifted)).toBe(true);
    const gradient = shifted[0].style?.gradient;
    expect(gradient?.focus?.[0]).toBeCloseTo(-.5);
    expect(gradient?.focus?.[1]).toBe(0);
    expect(gradient?.stops?.[0].offset).toBeCloseTo(.25);
    radial.setAttribute("fx","90%");
    expect(await svgPaths(path, {x:0,y:0,width:100,height:100}, matrix, [])).toBe(false);
    const linear = node("linearGradient", {gradientUnits:"userSpaceOnUse",x2:"100"},
      node("stop",{}), node("stop",{offset:"1","stop-color":"white"}));
    const d = "M25 0H75V100H25Z";
    expect(svgGradient(linear,d,matrix,1)).toMatchObject({fill:"#404040",gradient:{kind:"linear",color:"#bfbfbf"}});
    const expected = svgGradient(linear,d,matrix,1);
    linear.setAttribute("x2","50%");
    expect(svgGradient(linear,d,matrix,1,svgViewport(200,100))).toEqual(expected);
    const middle = node("clipPath",{},node("rect",{x:".25",width:".5",height:"1"}));
    const square = node("path",{d:"M0 0H1V1H0Z",fill:"url(#Ramp)","clip-path":"url(#Middle)"});
    linear.setAttribute("x2","1");
    square.ownerDocument.getElementById = id => (id === "Ramp" ? linear : middle) as HTMLElement;
    const cropped: Artwork[] = [];
    expect(await svgPaths(square,{x:0,y:0,width:100,height:100},matrix,cropped)).toBe(true);
    expect(cropped[0].style).toMatchObject({fill:"#404040",gradient:{color:"#bfbfbf"}});
    linear.setAttribute("spreadMethod","reflect");
    expect(svgGradient(linear,d,matrix,1)).toBeUndefined();
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
  }
});

import { chartWithWorkbook } from "../src/api/import/chart-workbook";

test("embedded workbook ranges restore missing series without replacing cached values or shifting sparse builds", async () => {
  const text = (tag:string, textContent:string) => Object.assign(node(tag), { textContent });
  const formula = (cells:string) => text("f", "'Sam''s Data'!" + cells);
  const plot = node("barChart", {}, node("ser", {},
    node("tx", {}, node("strRef", {}, formula("A1"), node("strCache", {}, chartPoint(0, "Published")))),
    node("cat", {}, node("strRef", {}, formula("$Z$2:$AB$2"))),
    node("val", {}, node("numRef", {}, formula("$B$2:$B$4"), node("numCache", {},node("ptCount",{val:"0"}))))));
  const workbook = node("workbook", {}, node("sheet", {name:"Sam's Data","r:id":"sheet"}));
  const strings = node("sst", {}, node("si", {}, node("r",{},text("t","North")),node("r",{},text("t","west"))));
  const data = node("worksheet", {},
    node("c",{r:"A1",t:"str"},text("v","Draft")),
    node("c",{r:"Z2",t:"s"},text("v","0")),
    node("c",{r:"AB2",t:"inlineStr"},node("is",{},text("t","South"))),
    node("c",{r:"B2"},text("v","0")),
    node("c",{r:"B3",t:"e"},text("v","#N/A")),
    node("c",{r:"B4"},text("f","2+3"),text("v","5")));
  const loaded:string[] = [];
  const restored = await chartWithWorkbook(plot, {
    related:async (_,type) => type === "sharedStrings" ? "strings" : "workbook",
    relations:async () => new Map([["sheet","data"]]),
    xml:async key => {
      loaded.push(key);
      return key === "workbook" ? workbook : key === "strings" ? strings : data;
    },
  });
  expect(loaded).toEqual(["workbook","strings","data"]);
  const [series] = chartSeries(restored);
  expect(series.name).toBe("Published");
  expect(series.count).toBe(3);
  expect(series.data.map(p => [p.idx,p.category,p.value])).toEqual([[0,"Northwest",0],[2,"South",5]]);
  expect(chartSeries(plot)[0].data).toEqual([]);
});

test("parallel text commands share one click and preserve their own targets and delays", () => {
  const slide = page("s", ["x","y"]);
  for (const item of slide.sheet.items) item.content = {kind:"text",text:"ABC"};
  const action = (id:string, name:string, value:string, start:number, delay:string) =>
    node("set",{},node("cBhvr",{},
      node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay}))),
      node("spTgt",{spid:id},node("charRg",{st:String(start),end:"3"})),
      Object.assign(node("attrName"),{textContent:name})),
      node("to",{},node("strVal",{val:value})));
  const data = structuredClone(emptyAnimation);
  const xml = node("timing",{},
    node("cTn",{id:"15",nodeType:"clickEffect",presetClass:"emph",spd:"200000"},
      node("stCondLst",{},node("cond",{delay:"0"})),
      action("x","style.fontWeight","bold",0,"400"),
      action("x","style.fontStyle","italic",1,"400"),
      action("y","style.textDecorationUnderline","true",2,"600")));
  const source = builds(data,slide,xml);
  expect(data.sequences.s).toHaveLength(2);
  const [frame, underline] = data.sequences.s;
  expect(frame.delay).toBe(.2);
  expect(source[frame.id]).toEqual([{node:"15",targets:["x"]}]);
  expect(source[underline.id]).toEqual([{node:"15",targets:["y"]}]);
  expect(underline).toMatchObject({automatic:true,delay:.1});
  const {y} = data.transitions[underline.id].changes;
  const {x} = data.transitions[frame.id].changes;
  expect(x.style).toEqual({typography:{runs:[
    {start:0,end:1,bold:true}, {start:1,end:3,bold:true,italic:true},
  ]}});
  expect(y.style).toEqual({typography:{runs:[{start:2,end:3,underline:true}]}});
  expect(y.timing?.ease).toBe("cut");

  const delayed = structuredClone(emptyAnimation);
  const later = node("timing",{},
    node("cTn",{id:"16",nodeType:"clickEffect",presetClass:"emph"},
      action("x","style.fontWeight","normal",0,"800"),
      action("x","style.fontWeight","bold",0,"200")),
    node("cTn",{id:"17",nodeType:"withEffect",presetClass:"emph"},
      action("x","style.fontStyle","italic",1,"350")));
  const addresses = builds(delayed,slide,later);
  expect(delayed.sequences.s.map(f=>[f.automatic,f.delay])).toEqual([[false,.2],[true,.15],[true,.45]]);
  expect(delayed.sequences.s.map(f=>addresses[f.id].map(a=>a.node))).toEqual([["16"],["17"],["16"]]);
  const label = {...slide.sheet.items[0],parent:"s",style:{...defaultCircle,typography:defaultType}};
  const scene = {...emptyScene, animation:delayed, order:["s"], objectOrder:["x"], objects:{x:label}} as Scene;
  expect([1,2,3].map(index=>poseTracks(scene,{owner:"s",index})().objects.x.style?.typography?.runs)).toEqual([
    [{start:0,end:3,bold:true}],
    [{start:0,end:1,bold:true},{start:1,end:3,bold:true,italic:true}],
    [{start:0,end:1,bold:false},{start:1,end:3,bold:false,italic:true}],
  ]);

  const delay = {effects:new Map([["15",{delay:.5}]])};
  expect(writeTiming(xml,delay)).toBe(false);
  for (const condition of Array.from(xml.getElementsByTagNameNS("*","cond"))) condition.setAttribute("delay","400");
  expect(writeTiming(xml,delay)).toBe(true);
  const updated = structuredClone(emptyAnimation);
  builds(updated,slide,xml);
  const [next] = updated.sequences.s;
  expect(next.delay).toBe(.5);
  expect(updated.transitions[next.id].changes.x.style).toEqual(x.style);
  expect(updated.transitions[next.id].changes.y.style).toEqual(y.style);
});

test("font and strike switches use the theme and preserve other inline marks", () => {
  const slide = page("s", ["label"]);
  const label = slide.sheet.items[0];
  label.content = {kind:"text", text:"AB"};
  const theme = node("theme",{},node("majorFont",{},node("latin",{typeface:"Heading Family"})));
  const fonts = new Map([["heading family","font:assets/head.ttf#Heading Family"]]);
  Object.assign(slide.drawing, {palette:new Palette(theme,node("master"),fonts)});
  const action = (name:string, value:string) =>
    node("cTn",{nodeType:"clickEffect",presetClass:"emph"},
      node("set",{},node("cBhvr",{},
        node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay:"300"}))),
        node("spTgt",{spid:"label"},node("charRg",{st:"1",end:"2"})),
        Object.assign(node("attrName"),{textContent:name})),
        node("to",{},node("strVal",{val:value}))));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,node("timing",{},
    action("style.fontFamily","+mj-lt"),
    action("style.textDecorationLineThrough","1"),
    action("style.fontFamily","Missing Mixed Case"),
    action("style.textDecorationLineThrough","false")));
  const changes = data.sequences.s.map(frame => data.transitions[frame.id].changes.label);
  expect(data.sequences.s.map(frame => frame.delay)).toEqual([.3,.3,.3,.3]);
  const part = {start:1,end:2,font:fonts.get("heading family")};
  expect(changes[0].style).toEqual({typography:{runs:[part]}});
  expect(changes[1].style).toEqual({typography:{runs:[{...part,strikethrough:true}]}});
  expect(changes[3].style).toEqual({typography:{runs:[
    {...part,font:"fallback:Missing Mixed Case",strikethrough:false},
  ]}});
});

test("text switches retain previous runs, action delays and visibility across unknown emphasis clicks", () => {
  const slide = page("s", ["box","label"]);
  const label = slide.sheet.items[1];
  label.content = {kind:"text", text:"A\nBC"};
  const blue = {start:2,end:3,fill:"#0000FF"};
  label.style = {...defaultCircle, typography:{...defaultType,runs:[blue]}};
  slide.drawing.targets.set("box",slide.sheet.items);
  const action = (attribute:string, value:string, ...targets:Element[]) =>
    node("cTn",{nodeType:"clickEffect",presetClass:"emph"},
      node("set",{},node("cBhvr",{},
        node("cTn",{dur:"indefinite"},node("stCondLst",{},node("cond",{delay:"200"}))),
        node("spTgt",{spid:"box"},...targets), Object.assign(node("attrName"),{textContent:attribute})),
        node("to",{},node("strVal",{val:value}))));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,node("timing",{},
    action("style.fontWeight","bold",node("pRg",{st:"1",end:"1"})),
    action("style.textDecorationUnderline","true",node("charRg",{st:"3",end:"4"})),
    action("style.unknown","true"),
    action("style.fontStyle","italic"),
    action("style.fontWeight","normal")));
  const steps = data.sequences.s.map(frame => data.transitions[frame.id].changes);
  expect(data.transitions.s?.changes.label).toBeUndefined();
  expect(data.transitions.s?.changes.box).toBeUndefined();
  expect(data.sequences.s[0].delay).toBe(.2);
  expect(steps.map(Object.keys)).toEqual([["label"],["label"],[],["label"],["label"]]);
  expect(steps[0].label.timing?.ease).toBe("cut");
  expect(steps[1].label.style).toEqual({typography:{runs:[
    {...blue,bold:true}, {start:3,end:4,bold:true,underline:true},
  ]}});
  expect(steps[4].label.style).toEqual({typography:{runs:[
    {start:0,end:2,italic:true,bold:false}, {...blue,italic:true,bold:false},
    {start:3,end:4,italic:true,bold:false,underline:true},
  ]}});
  expect(label.style.typography.runs).toEqual([blue]);
});

import { poseTracks } from "../src/api/cels/pose-tracks";

test("delayed text switches keep their own start during spin and temporary opacity in either XML order", () => {
  for (const spin of [true, false]) for (const first of [true, false]) {
    const slide = page("s", ["label"]);
    const label = slide.sheet.items[0];
    label.content = {kind:"text", text:"Heading"};
    label.style = {...defaultCircle, typography:defaultType};
    const target = node("spTgt", {spid:"label"});
    const mark = node("cTn", {presetClass:"emph", nodeType:first ? "clickEffect" : "withEffect"},
      node("set", {}, node("cBhvr", {}, node("cTn", {dur:"1"}, node("stCondLst", {}, node("cond", {delay:"300"}))),
        target, Object.assign(node("attrName"), {textContent:"style.fontWeight"})),
      node("to", {}, node("strVal", {val:"bold"}))));
    const action = node("cBhvr", {}, node("cTn", {dur:"500",autoRev:"1"}), target,
      Object.assign(node("attrName"), {textContent:spin ? "r" : "style.opacity"}));
    const effect = node("cTn", {presetClass:"emph", presetID:spin ? "8" : "9", nodeType:first ? "withEffect" : "clickEffect"},
      spin ? node("animRot", {by:"5400000"}, action) : node("anim", {}, action, node("strVal", {val:"0.3"})));
    const animation = structuredClone(emptyAnimation);
    builds(animation, slide, node("timing", {}, ...(first ? [mark,effect] : [effect,mark])));
    const step = animation.transitions[animation.sequences.s[0].id];
    expect(playbackDuration(step)).toBe(1);
    expect(step.changes.label.timing).toMatchObject({ease:"cut",offset:.3});
    const scene = {...emptyScene, animation, order:["s"], objectOrder:["label"],
      objects:{label:{...label,parent:"s"}}} as Scene;
    const pose = poseTracks(scene,{owner:"s",index:1});
    for (const time of [.1,.29,.3,.5,.9,1]) {
      const item = pose(time).objects.label;
      expect(!!item.style?.typography?.runs?.[0]?.bold).toBe(time >= .3);
      if (spin) expect(item.rotation).toBeCloseTo(180 * Math.min(time,1-time));
      else expect(item.opacity ?? 1).toBe(time === 1 ? 1 : .3);
    }
  }
});

test("opacity switches keep held amounts and restore them after a temporary override", () => {
  const slide = page("s", ["a"]);
  const commands = ["freeze", "hold", "remove"].map((fill, i) =>
    node("cTn", {presetClass:"emph", presetID:"9", nodeType:"clickEffect", fill:"hold"},
      node("set", {}, node("cBhvr", {}, node("cTn", {dur:"1000", fill}),
        node("spTgt", {spid:"a"}), Object.assign(node("attrName"), {textContent:"style.opacity"})),
        node("to", {}, node(i ? "fltVal" : "strVal", {val:["0.2","0.4","0.1"][i]})))));
  const animation = structuredClone(emptyAnimation);
  builds(animation, slide, node("timing", {}, ...commands));
  const scene = {...emptyScene, animation, order:["s"], objectOrder:["a"],
    objects:{a:{...slide.sheet.items[0],parent:"s"}}} as Scene;
  for (const [index, start, active, end] of [[1,1,.2,.2],[2,.2,.4,.4],[3,.4,.1,.4]]) {
    const pose = poseTracks(scene,{owner:"s",index});
    expect(playbackDuration(animation.transitions[animation.sequences.s[index-1].id])).toBe(1);
    for (const t of [0,.01,.5,.99,1]) {
      expect(pose(t).objects.a.opacity ?? 1).toBeCloseTo(t === 0 ? start : t === 1 ? end : active);
    }
  }
  const filter = node("cTn", {presetClass:"emph", presetID:"9", nodeType:"clickEffect"},
    node("animEffect", {filter:"image", prLst:"opacity: 0.1"},
      node("cBhvr", {}, node("cTn", {dur:"1000"}), node("spTgt", {spid:"a"}))));
  builds(animation, slide, node("timing", {}, filter));
  expect(playbackDuration(animation.transitions[animation.sequences.s[3].id])).toBe(1);
  expect(poseTracks(scene,{owner:"s",index:4})(.5).objects.a.opacity).toBeCloseTo(.4);
  expect(writeOpacity(commands[1], .7)).toBe(true);
  expect(commands[1].getElementsByTagNameNS("*","fltVal")[0].getAttribute("val")).toBe("0.7");
  writeOpacity(commands[1], 2);
  expect(() => builds(structuredClone(emptyAnimation), slide, node("timing", {}, commands[1]))).toThrow("invalid_animation_opacity");
});

test("iterated text formatting preserves mixed runs and uses the entire link clock", () => {
  const slide = page("s", ["box","label"]);
  const label = slide.sheet.items[1];
  label.content = {kind:"text", text:"Go   by train"};
  slide.drawing.targets.set("box",slide.sheet.items);
  const data = structuredClone(emptyAnimation);
  for (const gap of [node("tmAbs",{val:"100"}),node("tmPct",{val:"20000"})]) {
    builds(data, slide, node("timing",{},node("cTn",{nodeType:"clickEffect",presetClass:"emph"},
      node("iterate",{type:"wd", backwards:"1"},gap),
      node("set",{},node("cBhvr",{},node("cTn",{dur:"500"}),
        node("spTgt",{spid:"box"}), Object.assign(node("attrName"),{textContent:"style.fontStyle"})),
        node("to",{},node("strVal",{val:"italic"}))))));
    const timing = data.transitions[data.sequences.s[0].id].changes.label.timing!;
    expect(timing.duration).toBeCloseTo(.7);
    const steps = timing.textSteps!;
    expect(steps.offsets).toEqual([0,5,8,13]);
    expect(steps.interval).toBeCloseTo(1/7);
    const old = [{start:0,end:13,bold:true}], next = [{start:0,end:13,italic:true}];
    expect(steppedRuns(old,next,steps,.1)).toEqual([{...old[0],end:8},{...next[0],start:8}]);
    expect(steppedRuns(old,next,{...steps,backwards:false},1/7)).toEqual([{...next[0],end:8},{...old[0],start:8}]);
    expect(steppedRuns(old,next,steps,.3)).toEqual(next);
  }
  expect(textOffsets("!á🌳B", "character",1,6)).toEqual([1,3,5,6]);
  expect(textOffsets("AB\nCD\r\nEF", "character")).toEqual([0,1,3,4,7,8,9]);
});

test("SVG pictures fit the source viewport before cropping and stretching on the slide", () => {
  const box = { width:"240", height:"180pt", viewBox:"10 15 200 100" };
  const viewport = svgViewport(200, 100);
  expect(svgWindow(node("svg", box))).toEqual({ x:10, y:-35, width:200, height:200, viewport, slice:false });
  expect(svgWindow(node("svg", { ...box, preserveAspectRatio:"xMidYMax meet" }))).toEqual({
    x:10, y:-85, width:200, height:200, viewport, slice:false,
  });
  expect(svgWindow(node("svg", { ...box, preserveAspectRatio:"xMaxYMin slice" }))).toEqual({
    x:110, y:15, width:100, height:100, viewport, slice:true,
  });
  expect(svgWindow(node("svg", { ...box, preserveAspectRatio:"none" }))).toEqual({
    x:10, y:15, width:200, height:100, viewport, slice:false,
  });
  expect(svgWindow(node("svg", { width:"2in", height:"96px" }))).toEqual({
    x:0, y:0, width:192, height:96, viewport:svgViewport(192,96), slice:false,
  });
  expect(svgWindow(node("svg", { width:"50%", height:"96px" }))).toBeUndefined();
  expect(svgWindow(node("svg", { ...box, viewBox:"0 0 100 0" }))).toBeUndefined();
});

test("an overhanging curve clips at the picture edge without flattening its neighbors", async () => {
  const layers: Artwork[] = [];
  const paint = { ...svgDefaults, viewport:svgViewport(250,125) };
  const box = { x:0, y:0, width:300, height:300 };
  const matrix = { transformPoint: ({x,y}: DOMPoint) => ({x:x/250,y:y/125}) } as DOMMatrix;
  const picture = node("svg", {},
    node("circle", { cx:"84%", cy:"85%", r:"10%" }),
    node("rect", { x:"270", width:"10", height:"30" }),
    node("rect", { x:"25", width:"25", height:"25", fill:"#336699" }));
  expect(await svgPaths(picture, box, matrix, layers, [], paint)).toBe(true);
  expect(layers).toHaveLength(2);
  const circle = layers[0].content;
  if (circle.kind !== "path") throw new Error("Expected the clipped circle");
  expect(Math.max(...circle.nodes.map(p => p.y))).toBeCloseTo(1);
  expect(circle.nodes.some(p => p.handle)).toBe(true);
  expect(layers[1].style?.fill).toBe("#336699");
});

test("SVG labels keep their baseline, anchor and local rotation as editable text", () => {
  const paint = {...svgDefaults};
  expect(applyPaint(paint, "font-family", "'Example Face', serif")).toBe(true);
  expect(paint.family).toBe("Example Face");
  expect(applyPaint(paint, "font-weight", "700")).toBe(true);
  expect(applyPaint(paint, "font-style", "italic")).toBe(true);
  expect(applyPaint(paint, "text-anchor", "middle")).toBe(true);
  expect(applyPaint(paint, "font-size", "12px")).toBe(true);
  expect(applyPaint(paint, "letter-spacing", "1")).toBe(true);
  const box = {x:20,y:50,width:200,height:200};
  const matrix = {a:.01,b:0,c:0,d:.01,transformPoint:() => ({x:.5,y:.5})} as unknown as DOMMatrix;
  const measure = () => ({width:60,height:30,baseline:22});
  const origin = {x:50,y:50};
  expect(svgText("Test",origin,matrix,box,paint,[],[],measure)).toMatchObject({
    x:89,y:128,width:62,height:30,rotation:0,content:{kind:"text",text:"Test"},
    style:{typography:{size:24,align:"center",face:"boldItalic",letterSpacing:2}},
  });
  const book = "font:assets/book.fntdata,,,#Example Face";
  const heavy = "font:assets/heavy.fntdata,,,#Heavy";
  const embedded = { ...paint, fonts: new Map([["example face",book],["heavy",heavy]]) };
  const emphasis = [{ start:0, end:2, paint:{ ...embedded, family:"HEAVY" } }];
  expect(svgText("Test",origin,matrix,box,embedded,emphasis,[],measure)?.style?.typography)
    .toMatchObject({font:book, runs:[{start:0, end:2, font:heavy}]});
  expect(svgText("Test",origin,matrix,box,paint,[],[],measure)?.style?.typography?.font).not.toBe(book);
  const spans = [{ start: 1, end: 3, paint: { ...paint, spacing: -.25 } }];
  expect(svgText("Test",origin,matrix,box,paint,spans,[],measure)?.style?.typography?.runs)
    .toEqual([{ start: 1, end: 3, letterSpacing: -.5 }]);
  const full = [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
  const mask = {contours:[full],evenOdd:true};
  expect(svgText("Test",origin,matrix,box,paint,[],[mask],measure)?.content.kind).toBe("text");
  // All corners are inside, but a hole cuts through the middle of the label.
  mask.contours.push(full.map(({x,y})=>({x:.45+.1*x,y:.45+.1*y})));
  expect(svgText("Test",origin,matrix,box,paint,[],[mask],measure)).toBeUndefined();
  Object.assign(matrix,{a:0,b:.01,c:-.01,d:0});
  expect(svgText("Test",origin,matrix,box,paint,[],[],measure)).toMatchObject({x:96,y:135,rotation:90});
  Object.assign(matrix,{c:.01});
  expect(svgText("Test",origin,matrix,box,paint,[],[],measure)).toMatchObject({x:82, y:135, rotation:90, style:{typography:{mirror:[false,true]}}});
  Object.assign(matrix,{c:.02});
  expect(svgText("Test",origin,matrix,box,paint,[],[],measure)).toMatchObject({
    x:97.5, y:135, width:31, rotation:90, stretch:[.5,1], style:{typography:{size:48,mirror:[false,true]}},
  });
  Object.assign(matrix,{d:.001});
  expect(svgText("Test",origin,matrix,box,paint,[],[],measure)).toBeUndefined();
  expect(applyPaint(paint, "font-size", "2em")).toBe(true);
  expect(paint.fontSize).toBe(24);
  expect(applyPaint(paint, "font-size", "2ex")).toBe(false);
});

test("SVG text strokes inherit, scale and turn off on individual editable runs", () => {
  const paint = {...svgDefaults, stroke:"currentcolor", color:"#369", width:1.5, strokeAlpha:.5};
  const box = {x:0,y:0,width:200,height:200};
  const matrix = {a:.01,b:0,c:0,d:.01,transformPoint:() => ({x:.5,y:.5})} as unknown as DOMMatrix;
  const measure = () => ({width:60,height:30,baseline:22});
  const spans = [
    {start:0,end:1,paint:{...paint,stroke:"none"}},
    {start:2,end:3,paint:{...paint,stroke:"#F30",width:2}},
  ];
  const origin = {x:50,y:50};
  expect(svgText("Test",origin,matrix,box,paint,spans,[],measure)).toMatchObject({
    content:{kind:"text",text:"Test"},
    style:{stroke:"#33669980",strokeWidth:3,typography:{runs:[
      {start:0,end:1,strokeWidth:0},{start:2,end:3,stroke:"#FF330080",strokeWidth:4},
    ]}},
  });
  for (const override of [{width:51},{pattern:[2,3]},{stroke:"url(#g)"}]) {
    expect(svgText("Test",origin,matrix,box,{...paint,...override},[],[],measure)).toBeUndefined();
  }
  Object.assign(matrix,{transformPoint:() => ({x:.005,y:.5})});
  expect(svgText("Test",origin,matrix,box,paint,spans,[],measure)).toBeUndefined();
});

test("SVG lines resolve nested styles, whitespace, and successive baseline shifts", () => {
  const text = (nodeValue: string) => ({nodeType:3, nodeValue});
  const span = (attrs: Record<string,string>, ...childNodes: unknown[]) =>
    Object.assign(node("tspan",attrs), { childNodes });
  const budget = {active:new Set<Element>(),remaining:100,characters:1000};
  const lines: Parameters<typeof readSvgRuns>[2] = [];
  const label = Object.assign(node("text",{x:"7",y:"11"}),{childNodes:[
    text("  A  "),span({fill:"#F00",style:"fill:#123456"},text(" B"),span({"font-weight":"bold","font-size":"9pt",style:"font-size:125%;text-decoration:underline"},text("🐈"))),
    span({x:"9",dy:"1.5em","font-size":"10"},text("Next")), text(" line"),
  ]});
  expect(readSvgRuns(label,svgDefaults,lines,budget)).toBe(true);
  expect(lines.map(l=>[l.point,l.text])).toEqual([[{x:7,y:11},"A B🐈"],[{x:9,y:26},"Next line"]]);
  expect(lines[0].runs).toMatchObject([
    {start:2,end:3,paint:{fill:"#123456",bold:false}},
    {start:3,end:5,paint:{fill:"#123456",bold:true,fontSize:20,underline:true}},
  ]);
  expect(lines[1].runs).toMatchObject([{start:4,end:9,paint:{fontSize:16}}]);
  for (const attrs of [{x:"4 5"}, {transform:"skewX(20)"}, {dx:"4"}, {y:"15"}]) {
    const unsupported = Object.assign(node("text"),{childNodes:[text("A"),span(attrs,text("B"))]});
    expect(readSvgRuns(unsupported,svgDefaults,[],budget)).toBe(false);
  }
});

test("model-only diagrams use sibling order and keep presentation targets when the cache is empty", async () => {
  const refs = node("relIds", {"r:dm":"data","r:lo":"layout","r:cs":"colors"});
  const frame = node("graphicFrame", {}, refs, node("xfrm", {}, node("ext", {cx:"600000",cy:"200000"})));
  const model = node("dataModel", {}, node("dataModelExt",{relId:"cache"}),
    node("ptLst", {}, node("pt",{modelId:"b"}), node("pt",{modelId:"a"}),
      node("pt",{type:"pres",modelId:"shape"},node("prSet",{presAssocID:"a"}))),
    node("cxnLst", {}, node("cxn",{srcId:"root",destId:"b",srcOrd:"1"}),
      node("cxn",{srcId:"root",destId:"a",srcOrd:"0"})));
  const files = new Map([
    ["data",model],["cache",node("drawing",{},node("spTree",{},node("nvGrpSpPr")))],
    ["layout",node("layoutDef",{},node("alg",{type:"lin"}),node("shape",{type:"chevron"}))],
    ["colors",node("colorsDef",{},node("styleLbl",{name:"node1"},
      node("fillClrLst",{},node("schemeClr",{val:"accent4"}))))],
  ]);
  const links = new Map(Array.from(files.keys(),id=>[id,id]));
  for (const cached of [true,false]) {
    if (!cached) links.delete("cache");
    const graphics = await readGraphics(node("spTree",{},frame),links,{
      xml:async path=>files.get(path)!, relations:async path=>new Map([["part",path]]),
    });
    const graphic = graphics.get(frame)!;
    if (!("tree" in graphic)) throw Error("Expected diagram");
    expect(graphic.links.get("part")).toBe("data");
    expect(graphic.aliases.get("shape")).toEqual(["a"]);
    expect(Array.from(graphic.tree.children,s=>s.getAttribute("modelId"))).toEqual(["a","b"]);
    expect(graphic.tree.getElementsByTagNameNS("*","prstGeom")[0].getAttribute("prst")).toBe("chevron");
    expect(graphic.tree.getElementsByTagNameNS("*","schemeClr")[0].getAttribute("val")).toBe("accent4");
  }
});

test("cycles fit their frame and hierarchy connectors share one build target", () => {
  const frame = {x:0,y:0,width:720000,height:540000};
  for (const n of [2,3,4,5,8]) {
    const rows = diagramCycle(frame,n);
    expect(rows.length).toBe(n);
    for (const {box} of rows) {
      expect(box.x).toBeGreaterThanOrEqual(-1e-6);
      expect(box.y).toBeGreaterThanOrEqual(-1e-6);
      expect(box.x+box.width).toBeLessThanOrEqual(frame.width+1e-6);
      expect(box.y+box.height).toBeLessThanOrEqual(frame.height+1e-6);
    }
  }
  const model = node("dataModel",{},node("ptLst",{},node("pt",{modelId:"a"}),node("pt",{modelId:"b"})),
    node("cxnLst",{},node("cxn",{srcId:"a",destId:"b",parTransId:"edge"}),node("cxn",{srcId:"b",destId:"a"})));
  const tree = node("spTree");
  hierarchyDiagram(tree,diagramRoots(model),new Map(),frame,.2);
  expect(Array.from(tree.children,s=>s.getAttribute("modelId"))).toEqual(["edge","edge","a","b"]);
  const cycle = diagramTree(node("dataModel",{},model.children[0]),node("ext",{cx:"720000",cy:"540000"}),
    node("layoutDef",{},node("alg",{type:"cycle"})));
  expect(Array.from(cycle.children,s=>s.getAttribute("modelId"))).toEqual(["a","a-next","b","b-next"]);
});

test("picture strips fit the painted label, wrap across columns and center the final row", () => {
  // First image positions in points from reference renders at different frame sizes.
  for (const [width,height,columns,x,y] of [
    [280,400,1,0,15.8], [400,400,1,37.5,21.47], [480,320,1,102.66,9.1],
    [480,240,2,0,35.59], [480,160,2,20.93,2.29], [480,120,2,79.68,3.23],
    [480,60,3,8.55,4.09], [480,52,3,23.38,1.75],
  ]) {
    const cells = stripCells({x:0,y:0,width,height},3,3,1.03,.1);
    expect(cells.filter(cell=>cell.y===cells[0].y)).toHaveLength(columns);
    expect(Math.abs(cells[0].x-x)).toBeLessThan(1);
    expect(Math.abs(cells[0].y-y)).toBeLessThan(.6);
    if (columns<3) expect(cells[2].x+cells[2].width/2).toBeCloseTo(width/2);
    for (const cell of cells) {
      expect(cell.y).toBeGreaterThanOrEqual(0);
      expect(cell.y+1.03*cell.height).toBeLessThanOrEqual(height+.001);
      expect(cell.x+cell.width).toBeLessThanOrEqual(width+.001);
    }
  }
});

test("picture strip captions honor the font limit and keep separate build targets", async () => {
  const root = node("dataModel",{},node("ptLst",{},
    node("pt",{modelId:"entry"},node("t",{},node("p",{},node("r",{},node("t"))))),
    node("pt",{modelId:"composite",type:"pres"},node("prSet",{presAssocID:"entry"})),
    node("pt",{modelId:"caption",type:"pres"},node("prSet",{presAssocID:"entry",presName:"rect1"})),
    node("pt",{modelId:"image",type:"pres"},node("prSet",{presAssocID:"entry"}),
      node("spPr",{},node("blipFill",{},node("blip",{"r:embed":"photo"}))))));
  const tree = node("spTree");
  const layout = node("layoutDef",{},node("alg",{type:"snake"}),node("param",{type:"ar",val:"2"}),
    node("constr",{type:"primFontSz",val:"24"}));
  pictureStrip(tree,{x:0,y:0,width:400*12700,height:300*12700},diagramRoots(root),
    new Map(),layout,(_type,_name,fallback)=>fallback);
  const [caption,picture] = tree.children;
  expect(caption.getElementsByTagNameNS("*","defRPr")[0].getAttribute("sz")).toBe("2400");
  expect(caption.getElementsByTagNameNS("*","blip")).toHaveLength(0);
  expect(relationship(picture.getElementsByTagNameNS("*","blip")[0],"embed")).toBe("photo");
  expect(picture.getAttribute("modelId")).toBe("image");
  expect(caption.getAttribute("modelId")).toBe("caption");
  const frame = node("graphicFrame",{},node("relIds",{"r:dm":"data","r:lo":"layout"}),
    node("xfrm",{},node("ext",{cx:"5080000",cy:"3810000"})));
  const graphics = await readGraphics(node("spTree",{},frame),new Map([["data","data.xml"],["layout","layout.xml"]]),{
    xml:async path=>path==="data.xml" ? root : layout, relations:async()=>new Map(),
  });
  const graphic = graphics.get(frame)!;
  if (!("tree" in graphic)) throw Error("Expected diagram");
  expect(graphic.aliases).toEqual(new Map([
    ["entry",["caption","image"]],["composite",["caption","image"]],
  ]));
});

test("DrawingML colors survive themes, gradient stops, percent coordinates and opacity", () => {
  const blue = node("hslClr",{hue:"12600000",sat:"50%",lum:"40000"});
  const linear = node("scrgbClr",{r:"10%",g:"20000",b:"50000"},node("alpha",{val:"80%"}));
  const palette = new Palette(node("theme",{},node("clrScheme",{},node("accent1",{},blue))),node("master"));
  expect(palette.scheme("accent1","")).toBe("#336699");
  expect(palette.surface(node("spPr",{},node("gradFill",{},
    node("gsLst",{},node("gs",{pos:"0%"},node("schemeClr",{val:"accent1"})),node("gs",{pos:"100%"},linear)),
    node("path",{},node("fillToRect",{l:"25%",t:"75%"})),node("tileRect",{l:"10%",r:"10%"}))),""))
    .toEqual({fill:"#336699",gradient:{kind:"radial",color:"#597CBCCC",ellipse:[.1+.8*.25,.75,.4,.5]}});
  expect(palette.paint(node("solidFill",{},node("hslClr",{sat:"50%"})),"#AABBCC")).toBe("#AABBCC");
  expect(palette.paint(node("solidFill",{},node("prstClr",{val:"white"})),"")).toBe("#FFFFFF");
});

test("DrawingML color transforms use the correct channel space and preserve operation order", () => {
  const palette = new Palette(node("theme"),node("master"));
  const paint = (...steps:Element[])=>palette.paint(node("solidFill",{},node("srgbClr",{val:"336699"},...steps)),"");
  for (const [key,val,expected] of [
    ["inv","","#FBEFD7"], ["comp","","#996633"], ["gray","","#5F5F5F"],
    ["gamma","","#7CAACB"], ["invGamma","","#082251"],
    ["hue","5400000","#669933"], ["hueOff","-5400000","#339933"],
    ["hueMod","50%","#4D9933"], ["red","50%","#BC6699"],
    ["greenMod","50000","#334999"], ["blueOff","10000","#3366AD"],
  ]) expect(paint(node(key,val ? {val} : {}))).toBe(expected);
  expect(paint(node("hueOff",{val:"-70200000"}))).toBe(rotateHue("#336699",-1170));
  expect(paint(node("sat",{val:"0"}),node("hue",{val:"0"}),node("sat",{val:"100%"}))).toBe("#CC0000");
  expect(paint(node("red",{val:"100%"}),node("inv"))).not.toBe(paint(node("inv"),node("red",{val:"100%"})));
});

test("a non-RGB animation target becomes an editable native color change", () => {
  const slide = page("s",["9"]);
  Object.assign(slide.drawing,{palette:new Palette(node("theme"),node("master"))});
  const root = node("sld");
  writeBuilds(root,[{automatic:false,delay:0,effects:[{
    target:"9",period:500,paint:{attribute:"fillcolor",color:"#FFFFFF"},
  }]}],new Map([["9",9]]));
  const action = root.getElementsByTagNameNS("*","animClr")[0];
  const target = action.getElementsByTagNameNS("*","to")[0];
  target.removeChild(target.firstElementChild!);
  target.append(node("hslClr",{hue:"12600000",sat:"50000",lum:"40000"},node("comp")));
  const data = structuredClone(emptyAnimation);
  builds(data,slide,root);
  const change = data.transitions[data.sequences.s[0].id].changes["9"];
  expect(change.style).toEqual({fill:"#996633"});
  expect(change.timing).toMatchObject({rgb:true,duration:.5});
});

test("maximum text spacing switches each color exactly at the unit boundary", () => {
  const steps = {unit:"word" as const, offsets:[0,3,6,11], interval:.5};
  expect(stepProgress(steps, 1, .49)).toBe(0);
  expect(stepProgress(steps, 1, .5)).toBe(1);
  expect(stepProgress({...steps, backwards:true}, 0, .99)).toBe(0);
});

test("color builds overlap each word or grapheme on a single editable link", () => {
  for (const [unit, text, offsets] of [
    ["wd", "Go by train", [0, 3, 6, 11]],
    ["lt", "A😀B", [0, 1, 3, 4]],
  ] as const) for (const backwards of [false, true]) {
    const slide = page("s", ["9"]);
    const label = slide.sheet.items[0];
    label.content = {kind:"text", text};
    const mark = {start:offsets[1], end:offsets[2], fill:"#0000FF", bold:true};
    label.style = {...defaultCircle, fill:"#000000", typography:{...defaultType, runs:[mark]}};
    Object.assign(slide.drawing, {palette:new Palette(node("theme"), node("master"))});
    const root = node("sld");
    writeBuilds(root, [{automatic:false, delay:0, effects:[
      {target:"9",period:1000,paint:{attribute:"style.color",color:"#FF0000"}},
    ]}], new Map([["9",9]]));
    const clock = Array.from(root.getElementsByTagNameNS("*","cTn")).find(n => n.getAttribute("presetClass") === "emph")!;
    clock.append(node("iterate",{type:unit, backwards:backwards ? "1" : "0"},node("tmAbs",{val:"500"})));
    const data = structuredClone(emptyAnimation);
    builds(data,slide,root);
    expect(data.sequences.s).toHaveLength(1);
    const change = data.transitions[data.sequences.s[0].id].changes["9"];
    const steps = change.timing!.textSteps!;
    expect(change.timing).toMatchObject({rgb:true,duration:2,textSteps:{offsets,interval:.25,backwards}});
    const mid = mergeFields({style:label.style},change,.5,true,steps);
    const runs = mid.style.typography.runs;
    expect(runs[backwards ? 2 : 0].fill).toBe("#FF0000");
    expect(runs[1]).toMatchObject({...mark,fill:"color-mix(in srgb, #0000FF 50%, #FF0000)"});
    expect(runs[backwards ? 0 : 2].fill).toBe("#000000");
  }
});

test.each(["default","whole","allAtOnce","p"])("text visibility respects the matching build group (%s)", build => {
  const slide = page("s", ["9"]);
  slide.sheet.items[0].content = {kind:"text", text:"Stay\nGo now\nAgain"};
  const data = structuredClone(emptyAnimation);
  const root = node("timing",{},
    node("cTn",{nodeType:"clickEffect",presetClass:"entr",presetID:"10",grpId:"4"},
      node("iterate",{type:"wd"},node("tmAbs",{val:"200"})),
      node("animEffect",{filter:"fade"},node("cBhvr",{},node("cTn",{dur:"400"}),
        node("spTgt",{spid:"9"},node("txEl",{},node("pRg",{st:"1",end:"1"})))))),
    node("bldLst",{},node("bldP",{spid:"9",grpId:"3",build:"whole"}),
      node("bldP",{spid:"9",grpId:"4",...(build !== "default" && {build})})));
  builds(data,slide,root);
  const all = build === "whole" || build === "default";
  const initial = data.transitions.s.changes["9"];
  expect(all ? initial.show : initial.paragraphs).toEqual(all ? false : [1,0,1]);
  const change = data.transitions[data.sequences.s[0].id].changes["9"];
  expect(change.timing?.textSteps?.offsets).toEqual(all ? [0,5,8,12,17] : [5,8,11]);
  expect(change.timing?.duration).toBeCloseTo(all ? 1 : .6);
});

test("word fades keep preceding rows fixed, overlap in place and reverse the exit", () => {
  const slide = page("s", ["9"]);
  const label = slide.sheet.items[0];
  const text = "Stay\nGo by train";
  label.content = { kind:"text", text };
  const style = { ...defaultCircle, fill:"#112233", typography:{...defaultType,
    runs:[{ start:8, end:10, fill:"#336699", bold:true }] } };
  const data = structuredClone(emptyAnimation);
  const root = node("sld");
  writeBuilds(root, [true,false].map(show => ({
    automatic:false, delay:0, effects:[{target:"9", paragraph:1, show, period:1000, filter:"fade"}],
  })), new Map([["9",9]]));
  for (const clock of Array.from(root.getElementsByTagNameNS("*","cTn"))) {
    const kind = clock.getAttribute("presetClass");
    if (kind === "entr" || kind === "exit") clock.append(node("iterate",
      {type:"wd", backwards:kind === "exit" ? "1" : "0"},node("tmAbs",{val:"500"})));
  }
  builds(data,slide,root);
  expect(data.sequences.s).toHaveLength(2);
  expect(data.transitions.s.changes["9"].paragraphs).toEqual([1,0]);
  for (const [i, key] of data.sequences.s.entries()) {
    const change = data.transitions[key.id].changes["9"];
    expect(change.timing).toMatchObject({duration:2,textSteps:{unit:"word",offsets:[5,8,11,16],interval:.25,backwards:!!i}});
    const runs = revealRuns(text, style, [1,i], change, change.timing!.textSteps!, .5);
    expect(runs[0]).toEqual({start:0,end:5});
    expect(runs[1]).toEqual({start:5,end:8});
    const wipe = { ...change, appear:"wipeRight", disappear:"wipeRight" };
    const settled = revealRuns(text, style, [1,i], wipe, change.timing!.textSteps!, .5);
    const moving = revealRuns(text, style, [1,i], wipe, change.timing!.textSteps!, .5, 1);
    expect(settled[1].fill).toBeUndefined();
    expect(settled[2].fill).toBe("transparent");
    expect(moving[1].fill).toBe("transparent");
    expect(moving[2].fill).toEqual(style.typography?.runs?.[0]?.fill);
    expect(runs[2]).toMatchObject({start:8,end:10,bold:true,fill:"color-mix(in srgb, #336699 50%, transparent)"});
    expect(runs[runs.length-1]).toEqual({start:11,end:16,fill:"transparent"});
  }
});

test("one-character clicks stagger on grapheme boundaries without changing the text box", () => {
  const slide = page("s", ["9"]);
  const text = "á🌳B";
  slide.sheet.items[0].content = {kind:"text", text};
  const data = structuredClone(emptyAnimation);
  builds(data, slide, node("timing",{},node("cTn",{nodeType:"clickEffect",presetClass:"entr",presetID:"1"},
    node("iterate",{type:"lt"},node("tmAbs",{val:"100"})),
    node("set",{},node("cBhvr",{},node("cTn",{dur:"1"}),node("spTgt",{spid:"9"}))))));
  const change = data.transitions[data.sequences.s[0].id].changes["9"];
  expect(change).toMatchObject({show:true, appear:"instant", timing:{ease:"linear",textSteps:{offsets:[0,2,4,5]}}});
  expect(change.timing!.duration).toBeCloseTo(.201);
  expect(revealRuns(text,defaultCircle,undefined,change,change.timing!.textSteps!,.25).map(run=>run.fill))
    .toEqual([undefined,"transparent","transparent"]);
});

test("shadow offsets follow rotation and explicit effects replace the theme", () => {
  const shadow = node("outerShdw", {blurRad:"800", dir:"5400000", dist:"1200"},
    node("schemeClr", {val:"phClr"}, node("alpha", {val:"50000"})));
  const theme = node("theme", {}, node("fmtScheme", {}, node("effectStyleLst", {},
    node("effectStyle", {}, node("effectLst", {}, shadow)))));
  const ref = node("effectRef", {idx:"1"}, node("srgbClr", {val:"B9314F"}));
  const palette = new Palette(theme, node("master"));
  const style = palette.effect(node("spPr"), .01, ref);
  expect(style).toMatchObject({effect:"shadow", blur:4, effectColor:"#B9314F80"});
  const box = { x:10, y:20, width:80, height:40, rotation:90 };
  const projected = shadowGeometry({ ...defaultCircle, ...style }, box);
  expect(projected.x).toBeCloseTo(-12);
  expect(projected.y).toBeCloseTo(0);
  const fixed = node("outerShdw", {rotWithShape:"0", dist:"200"}, node("srgbClr", {val:"112233"}));
  expect(palette.effect(node("spPr", {}, node("effectLst", {}, fixed)), .01, ref))
    .toEqual({effect:"shadow", blur:0, effectColor:"#112233", shadowX:2, shadowY:0});
  expect(palette.effect(node("spPr", {}, node("effectLst")), .01, ref)).toBeUndefined();
  const glow = node("glow", {rad:"600"}, node("srgbClr", {val:"A0EEC0"}));
  expect(palette.effect(node("rPr", {}, node("effectLst", {}, glow)), .01))
    .toEqual({effect:"glow", blur:3, effectColor:"#A0EEC0"});
});

test("projected shadows keep their pivot through rotation and resizing", () => {
  const palette = new Palette(node("theme"),node("master"));
  const fixed = node("outerShdw", {sx:"-50000",sy:"75%",kx:"1800000",algn:"tr",rotWithShape:"0"});
  const style = { ...defaultCircle, ...palette.effect(node("spPr", {}, node("effectLst", {}, fixed)), 1) };
  expect(style).toMatchObject({ shadowScaleX:-50, shadowScaleY:75, shadowSkewX:30, shadowOriginX:100, shadowOriginY:0 });
  const box = { x:0, y:0, width:200, height:100, rotation:90 };
  // At 90 degrees the page-aligned top right is (150,-50). In the
  // unrotated object's own axes it is (200,0).
  expect(shadowGeometry(style, box).transform).toContain("0.75 150 -50)");
  const local = { ...style, shadowRotate:true };
  expect(shadowGeometry(local, box).transform).toContain("0.75 200 0)");
  expect(shadowGeometry(local, { ...box, width:300 }).transform).toContain("0.75 300 0)");
  expect(shadowGeometry({ ...style, shadowScaleX:100, shadowScaleY:100, shadowSkewX:0 }, box).transform)
    .toBe("translate(0 0)");
});

test("Office measures displayed page fields and list continuations without changing their editing offsets", () => {
  const theme = node("theme");
  const palette = new Palette(theme, node("master"), new Map([["calibri", "Carlito"]]));
  const read = (...paragraphs: Element[]) => typeLayer([node("sp", {}, node("txBody", {},
    node("bodyPr", { wrap: "none", lIns: "0", rIns: "0", tIns: "0", bIns: "0" }), ...paragraphs))],
    { x: 100, y: 100, width: 180, height: 250 }, palette, theme, 1/6350, 12)!;
  const run = (text: string, sz = "1800") => node("r", {}, node("rPr", { sz }), Object.assign(node("t"), { textContent: text }));
  const spacing = spyOn(tracking, "officeTrackingDelta").mockReturnValueOnce(.025);
  const measure = spyOn(textMetrics, "naturalTextSize").mockReturnValue({ width: 150, height: 86, baseline: 76 });
  try {
    const number = node("fld", { type: "slidenum" }, node("rPr", { sz: "1800" }));
    const label = read(node("p", {}, run("p."), number, run(" ABCDE", "4200")));
    expect(spacing.mock.calls[0][1]).toBe("p.12 ABCDE");
    expect(spacing.mock.calls[0][0].runs).toEqual([{ start: 4, end: 10, size: 84 }]);
    expect(label.style?.typography?.letterSpacing).toBe(.025);
    expect(measure.mock.calls[0][0]).toBe("p.12 ABCDE");
    expect(measure.mock.calls[0][1].runs).toEqual([{ start: 4, end: 10, size: 84 }]);
    expect(label.style?.typography?.runs).toEqual([{ start: 12, end: 18, size: 84 }]);
    expect(label.content).toMatchObject({ text: "p." + pageField + " ABCDE" });

    const wide = run("wide"), tight = run("tight");
    wide.children[0].setAttribute("spc", "100");
    tight.children[0].setAttribute("spc", "-50");
    const spaced = read(node("p", {}, wide, run("none"), tight));
    expect(spaced.style?.typography).toMatchObject({ letterSpacing: 2, runs: [
      { start: 4, end: 8, letterSpacing: 0 }, { start: 8, end: 13, letterSpacing: -1 },
    ] });

    const bullet = node("pPr", {}, node("buChar", { char: "•" }));
    const continued = read(node("p", {}, bullet, run("AB"), node("br"), run("CD")));
    const separate = read(node("p", {}, bullet, run("AB")), node("p", {}, bullet, run("CD")));
    expect(continued.y).toBe(separate.y);
    expect(continued.content).toMatchObject({ text: "AB\u2028CD" });
  } finally {
    measure.mockRestore();
    spacing.mockRestore();
  }
});

test("one emphasis trigger can scale and spin with independent child clocks and targets", () => {
  for (const same of [true,false]) for (const spinFirst of [true,false]) {
    const slide = page("s", ["a","b"]);
    const data = structuredClone(emptyAnimation);
    const scale = node("animScale", {}, node("cBhvr", {}, node("cTn", {dur:"800"}),
      node("spTgt", {spid:"a"})), node("by",{x:"150000",y:"200000"}));
    const spin = node("animRot", {by:"5400000"}, node("cBhvr", {},
      node("cTn", {dur:"200",autoRev:"1"}, node("stCondLst",{},node("cond",{delay:"300"}))),
      node("spTgt", {spid:same ? "a" : "b"})));
    const effect = node("cTn", {id:"5",nodeType:"clickEffect",presetClass:"emph"},
      node("stCondLst",{},node("cond",{delay:"100"})),
      node("childTnLst",{},...(spinFirst ? [spin,scale] : [scale,spin])));
    builds(data,slide,node("timing",{},effect));
    expect(data.sequences.s).toHaveLength(1);
    const [frame] = data.sequences.s;
    expect(frame).toMatchObject({automatic:false,delay:.1});
    const step = data.transitions[frame.id];
    expect(playbackDuration(step)).toBeCloseTo(.8);
    expect(step.changes.a).toMatchObject({stretch:[1.5,2], timing:{duration:.8}});
    const turn = step.changes[same ? "a" : "b"];
    expect(turn.rotation).toBeCloseTo(90);
    const clock = same ? turn.rotationTiming : turn.timing;
    expect(clock).toMatchObject({spin:true,offset:.3,duration:.4,autoReverse:true});
    for (const [time, fraction] of [[.2,0],[.4,.5],[.5,1],[.6,.5],[.8,0]])
      expect(linkProgress(clock,time/.8,.8)).toBeCloseTo(fraction);
  }
});

test("group scale and turn preserve both axis factors through every frame in either order", () => {
  for (const spinFirst of [true, false]) {
    const slide = page("s", ["a", "b"]);
    const items = slide.sheet.items;
    items[1].x = 300;
    items.forEach(item => item.groups = ["g"]);
    slide.drawing.targets.set("7", items);
    const spin = { target:"g", period:1000, spin:5400000 };
    const grow = { target:"g", period:500, grow:[.8,1.2] as [number, number] };
    const root = node("sld");
    writeBuilds(root, [{ automatic:false, delay:0, effects:spinFirst ? [spin,grow] : [grow,spin] }], new Map([["g",7]]));
    const data = structuredClone(emptyAnimation);
    builds(data, slide, root);
    const step = data.transitions[data.sequences.s[0].id];
    const objects = Object.fromEntries(items.map(item => [item.id, {...item,parent:"s"}]));
    for (let frame = 1; frame < 60; frame++) {
      const t = frame / 60, angle = t * Math.PI / 2;
      const dw = Math.min(2*t, 1) * .2;
      const centers = groupCenters(objects, step, t, 1);
      for (const [id, sign] of [["a",-1],["b",1]] as const) {
        expect(centers.get(id)?.x).toBeCloseTo(200 + sign * 150 * (1-dw) * Math.cos(angle), 6);
        expect(centers.get(id)?.y).toBeCloseTo(20 + sign * 150 * (spinFirst ? 1+dw : 1-dw) * Math.sin(angle), 6);
      }
    }
    step.changes.b.x = Number(step.changes.b.x) + 1;
    expect(groupCenters(objects, step, .5, 1).size).toBe(0);
  }
});

test.each([
  "forward","return","repeat","partial","round trips","spin","parallel spin","long spin","smooth spin","ramped spin",
  "return spin","round trips spin","partial return spin","repeat spin","partial spin","parallel return spin",
])("text switches cut a concurrent curve at the authored time during %s travel", (direction) => {
  const slide = page("s", ["a", "b"]);
  Object.assign(slide.sheet, {width:1000, height:500});
  for (const item of slide.sheet.items) item.content = {kind:"text",text:"ABC"};
  const motion = node("cTn",{id:"1",nodeType:"clickEffect",presetClass:"path",accel:"20000",decel:"30000"},
    node("animMotion",{path:"M 0 0 C .1 -.2 .4 .7 .5 .5 E"},node("cBhvr",{},
      node("cTn",{dur:"1000"}),node("spTgt",{spid:"a"}))));
  const reverse = direction === "return" || direction === "round trips";
  const cycles = direction === "partial" ? 2.5 : ["repeat","round trips"].includes(direction) ? 2 : 1;
  if (reverse) motion.setAttribute("autoRev","1");
  motion.setAttribute("repeatCount", String(cycles*1000));
  motion.getElementsByTagNameNS("*","cTn")[0].setAttribute("dur",String(1000/cycles/(reverse ? 2 : 1)));
  const rotating = direction.startsWith("parallel") ? "b" : "a";
  const reverseSpin = direction.includes("return spin") || direction === "round trips spin";
  const spins = direction === "partial return spin" ? 1.75 : direction === "partial spin" ? 2.5
    : ["repeat spin","round trips spin"].includes(direction) ? 2 : 1;
  const looping = reverseSpin || spins !== 1;
  for (const item of slide.sheet.items) item.rotation = 17;
  const smooth = looping || direction === "smooth spin" || direction === "ramped spin";
  const span = direction === "long spin" ? 1.2 : 1;
  const spinDuration = direction === "long spin" ? 1100 : 750 / spins / (reverseSpin ? 2 : 1);
  const ramp = direction === "ramped spin" ? {accel:"40000",decel:"60000"} : {accel:"10000",decel:"20000"};
  const spin = direction.endsWith("spin") ? [node("cTn",{id:"3",nodeType:"withEffect",presetClass:"emph",presetID:"8",
    ...(reverseSpin && {autoRev:"1"}), repeatCount:String(spins*1000)},
    node("stCondLst",{},node("cond",{delay:"100"})),
    node("animRot",direction.startsWith("partial") ? {to:"-31380000"} : {by:"-32400000"},node("cBhvr",{},
      node("cTn",{dur:String(spinDuration), ...(smooth && ramp)}),
      node("spTgt",{spid:rotating}))))] : [];
  const source = structuredClone(emptyAnimation);
  builds(source,slide,node("timing",{},motion,...spin));
  const objects = Object.fromEntries(slide.sheet.items.map(item => [item.id,
    {...item,parent:"s",style:{...defaultCircle,typography:defaultType}}]));
  const scene = {...emptyScene,animation:source,order:["s"],objectOrder:["a","b"],objects} as Scene;
  const reference = poseTracks(scene,{owner:"s",index:1});
  for (const target of ["a","b"]) {
    const animation = structuredClone(emptyAnimation);
    const switches = ["250","600","1000"].map((delay,i) => node("set",{},node("cBhvr",{},
      node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay}))),
      node("spTgt",{spid:target}),Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
      node("to",{},node("strVal",{val:i===1?"normal":"bold"}))));
    builds(animation,slide,node("timing",{},motion,...spin,
      node("cTn",{id:"2",nodeType:"withEffect",presetClass:"emph"},...switches)));
    let elapsed = 0;
    const changes = [];
    for (const [i,frame] of animation.sequences.s.entries()) {
      expect(frame.automatic).toBe(i>0);
      const step = animation.transitions[frame.id];
      elapsed += frame.delay;
      const duration = playbackDuration(step);
      if (step.changes[target]?.style) changes.push(Math.round((elapsed + (step.changes[target].motion ? duration : 0))*1000));
      const pose = poseTracks({...scene,animation},{owner:"s",index:i+1});
      for (let n=0; n<=60; n++) {
        const t = elapsed + duration*n/60;
        const baseline = reference(t / span).objects;
        const expected = baseline.a;
        const sample = pose(n/60).objects;
        const actual = sample.a;
        // The incoming pose of a forward restart is immediately followed by a cut.
        const restart = !reverseSpin && spins > 1 && t > .1 && t < .85 &&
          Math.abs((t-.1)*spins/.75 - Math.round((t-.1)*spins/.75)) < 1e-9;
        const beforeCut = restart && (duration > 0 ? n === 60 : n < 60);
        expect(sample[rotating].rotation).toBeCloseTo(beforeCut ? 17 - 540 : baseline[rotating].rotation!, 6);
        expect(Math.hypot(actual.x-expected.x,actual.y-expected.y)).toBeLessThan(.25);
        if (n > 0 && n < 60 && duration > 0) {
          const bold = sample[target].style?.typography?.runs?.[0]?.bold;
          expect(!!bold).toBe((t >= .25 && t < .6) || t >= 1);
        }
      }
      elapsed += duration;
    }
    if (target === "a" && !looping) expect(animation.sequences.s).toHaveLength(direction === "long spin" ? 4 : 3);
    expect(changes).toEqual([250,600,1000]);
    expect(elapsed).toBeCloseTo(span);
  }
});

test.each([
  "one turn","repeat","reverse","partial","path first","spin first","repeat moving","reverse moving",
  "return path","repeated path","partial path","early return path",
])("text switches preserve a group's shared pivot during %s", mode => {
  const slide = page("s", ["a","b"]);
  const [a,b] = slide.sheet.items;
  Object.assign(a, {groups:["g"], rotation:45, content:{kind:"text",text:"AB"}});
  Object.assign(b, {groups:["g"], rotation:-15, x:300, y:60});
  slide.drawing.targets.set("group", [a,b]);
  slide.drawing.targetAngles.set("group", 30);
  const count = mode === "repeat" || mode === "repeat moving" ? 2 : mode === "partial" ? 1.5 : 1;
  const spin = node("cTn",{id:"1",nodeType:"clickEffect",presetClass:"emph",presetID:"8",
    repeatCount:String(count*1000),autoRev:mode.startsWith("reverse") ? "1" : "0"},
    node("animRot",{to:"-30600000"},node("cBhvr",{},
      node("cTn",{dur:"1000",accel:"40000",decel:"60000"}),node("spTgt",{spid:"group"}))));
  const span = mode.startsWith("reverse") ? 2 : count;
  const times = [125,550,1125,1430].filter(t => t < span*1000);
  const switches = times.map((t,i) => node("set",{},node("cBhvr",{},
    node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay:String(t)}))),
    node("spTgt",{spid:"a"}),Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
    node("to",{},node("strVal",{val:i%2?"normal":"bold"}))));
  const original = structuredClone(emptyAnimation), animation = structuredClone(emptyAnimation);
  const effects = [spin];
  if (mode.endsWith("first") || mode.endsWith("moving") || mode.endsWith("path")) {
    Object.assign(slide.sheet, {width:800,height:400});
    const path = node("cTn",{id:"3",nodeType:"withEffect",presetClass:"path"},
      node("animMotion",{path:"M 0 0 C .25 .2 -.1 .7 .5 .5 E"},node("cBhvr",{},
        node("cTn",{dur:mode === "early return path" ? "50" : span===2?"1600":"400"}),node("spTgt",{spid:"group"}))));
    if (mode.endsWith("return path")) path.setAttribute("autoRev","1");
    if (mode === "repeated path") path.setAttribute("repeatCount","2000");
    if (mode === "partial path") path.setAttribute("repeatCount","1500");
    if (mode === "path first") {
      path.setAttribute("nodeType","clickEffect");
      spin.setAttribute("nodeType","withEffect");
      effects.unshift(path);
    } else effects.push(path);
  }
  builds(original,slide,node("timing",{},...effects));
  builds(animation,slide,node("timing",{},...effects,node("cTn",{id:"2",nodeType:"withEffect",presetClass:"emph"},...switches)));
  const objects = Object.fromEntries([a,b].map(item => [item.id,{...item,parent:"s",style:{...defaultCircle,typography:defaultType}}]));
  const scene = {...emptyScene,animation,order:["s"],objectOrder:["a","b"],objects} as Scene;
  const reference = poseTracks({...scene,animation:original},{owner:"s",index:1});
  const marks = [];
  let error = 0;
  let elapsed = 0;
  for (const [i,frame] of animation.sequences.s.entries()) {
    expect(frame.automatic).toBe(i>0);
    elapsed += frame.delay;
    const step = animation.transitions[frame.id];
    const duration = playbackDuration(step);
    if (step.changes.a?.style) marks.push(Math.round((elapsed + duration)*1000));
    const pose = poseTracks(scene,{owner:"s",index:i+1});
    for (let n=0; duration && n<60; n++) {
      const t = elapsed + duration*n/60;
      const expected = reference(t/span).objects, actual = pose(n/60).objects;
      for (const id of ["a","b"]) {
        expect(actual[id].rotation).toBeCloseTo(expected[id].rotation!, 6);
        error = Math.max(error, Math.hypot(actual[id].x-expected[id].x, actual[id].y-expected[id].y));
      }
      expect(!!actual.a.style?.typography?.runs?.[0]?.bold).toBe(times.filter(ms => ms <= t*1000+1e-6).length%2 === 1);
    }
    elapsed += duration;
  }
  expect(error).toBeLessThan(effects.length > 1 ? .05 : 1e-6);
  expect(marks).toEqual(times);
  expect(elapsed).toBeCloseTo(span, 7);
});

test("formatting shares a turnaround and leaves unrelated repeats compact", () => {
  const clock = node("cTn", {dur:"400"});
  const pulse = node("cTn", {presetID:"10",autoRev:"1"},
    node("animEffect", {filter:"fade"}, node("cBhvr", {}, clock)));
  const action = node("set", {}, Object.assign(node("attrName"), {textContent:"style.fontWeight"}),
    node("to", {}, node("strVal", {val:"bold"})));
  const fade = {kind:"entr", wait:100, type:"clickEffect", node:pulse, action:pulse, clock};
  const mark = {kind:"emph", wait:500, type:"withEffect", node:action, action};
  expect(scheduleTrigger([fade])).toEqual([fade]);
  for (const wait of [0, 1000]) {
    const tracks = scheduleTrigger([fade, {...mark,wait}]);
    expect(tracks.map(t => t.wait)).toEqual(wait ? [100,1000] : [0,100]);
    expect(tracks.every(t => !t.pass)).toBe(true);
    expect(tracks[1].continuation).toBe(true);
  }
  const tracks = scheduleTrigger([fade, {...mark,wait:500 - 1e-10}]);
  expect(tracks.map(t => t.kind)).toEqual(["entr", "emph", "exit"]);
  expect(tracks.map(t => t.type)).toEqual(["clickEffect", "afterEffect", "withEffect"]);
  pulse.setAttribute("repeatCount","500000000");
  expect(scheduleTrigger([fade,mark])).toHaveLength(2);
});

test.each([
  "entr", "exit", "smooth entr", "smooth exit", "label entr", "label exit",
  "reverse entr", "reverse exit", "repeat entr", "repeat exit", "reverse repeat entr", "reverse repeat exit",
  "partial entr", "partial exit", "smooth reverse entr", "smooth reverse exit",
  "smooth ramp entr", "smooth ramp exit", "smooth ramp reverse repeat entr", "smooth ramp reverse repeat exit",
  "smooth ramp partial entr", "smooth ramp partial exit",
  "label repeat entr", "label reverse exit", "label single entr", "label single exit",
])("a concurrent %s fade keeps its clock across automatic font changes", mode => {
  const kind = mode.endsWith("entr") ? "entr" : "exit";
  const smooth = mode.startsWith("smooth");
  const ramp: [number, number] = mode.includes("ramp") ? [.4, .6] : [.1, .2];
  const reverse = mode.includes("reverse");
  const cycles = mode.includes("repeat") ? 2 : mode.includes("partial") ? 2.5 : 1;
  const passes = cycles * (reverse ? 2 : 1);
  const target = mode.startsWith("label") ? "a" : "b";
  const slide = page("s", ["a","b"]);
  slide.sheet.items[0].opacity = .6;
  slide.sheet.items[target === "a" ? 0 : 1].content = { kind: "text", text: "ABC" };
  const fade = node("cTn", { id:"1", nodeType:"clickEffect", presetClass:kind, presetID:"10",
    repeatCount:String(cycles*1000), ...(reverse && {autoRev:"1"}),
    ...(smooth && {accel:String(ramp[0]*100000),decel:String(ramp[1]*100000)}) },
    node("stCondLst", {}, node("cond", {delay:"100"})),
    node("animEffect", {filter:"fade", transition:kind === "entr" ? "in" : "out"}, node("cBhvr", {},
      node("cTn", {dur:String(1000/passes)}), node("spTgt", {spid:"a"}))));
  const marks = mode.includes("single") ? [350] : mode.includes("label repeat") ? [600,700] : [350,700];
  const switches = marks.map((ms,i) => node("set",{},node("cBhvr",{},
    node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay:String(ms)}))),
    node("spTgt",{spid:target}),Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
    node("to",{},node("strVal",{val:i?"normal":"bold"}))));
  const animation = structuredClone(emptyAnimation);
  builds(animation,slide,node("timing",{},fade,
    node("cTn",{id:"2",nodeType:"withEffect",presetClass:"emph"},...switches)));
  const objects = Object.fromEntries(slide.sheet.items.map(item => [item.id,
    {...item,parent:"s",style:{...defaultCircle,typography:defaultType}}]));
  const scene = {...emptyScene,animation,order:["s"],objectOrder:["a","b"],objects} as Scene;
  let elapsed = 0;
  const moments = [];
  for (const [i,frame] of animation.sequences.s.entries()) {
    expect(frame.automatic).toBe(i > 0);
    elapsed += frame.delay;
    const step = animation.transitions[frame.id];
    const duration = playbackDuration(step);
    if (step.changes[target]?.style) moments.push(Math.round(elapsed * 1000));
    const pose = poseTracks(scene, {owner:"s", index:i+1});
    const from = {...poseTracks(scene,{owner:"s",index:i})().objects.a,id:"a",kind:"object" as const};
    const to = {...pose().objects.a,id:"a",kind:"object" as const};
    for (let n=0; n<=60; n++) {
      const progress = n/60;
      const time = elapsed + duration*progress - .1;
      // At a restart the outgoing interval lands fully opaque or hidden,
      // then the automatic cut restores the previous visibility.
      const pos = time * passes;
      const atRestart = !reverse && time > 1e-9 && time < 1-1e-9 && Math.abs(pos-Math.round(pos)) < 1e-9;
      if (atRestart && duration === 0 && progress < 1) continue;
      const pass = Math.min(Math.floor(pos+1e-9), Math.ceil(passes)-1);
      const u = atRestart && duration && progress === 1 ? 1 : reverse && pass%2 ? 1-(pos-pass) : pos-pass;
      const phase = smooth ? eased({ease:"smooth",ramp},u) : u;
      const live = fadePose(from, to, {...step, duration, progress, before:[from], after:[to],
        timings:step.changes.a?.timing ? new Map([["a",step.changes.a.timing]]) : undefined}) ?? pose(progress).objects.a;
      if (duration && n > 0 && n < 60) {
        const bold = pose(progress).objects[target].style?.typography?.runs?.[0]?.bold;
        expect(!!bold).toBe(time + .1 >= marks[0]/1000 && (marks.length === 1 || time + .1 < marks[1]/1000));
      }
      expect(live.show === false ? 0 : live.opacity).toBeCloseTo(.6 * (kind === "entr" ? phase : 1-phase), 6);
    }
    elapsed += duration;
  }
  expect(moments).toEqual(marks);
  expect(elapsed).toBeCloseTo(1.1);
  const final = poseTracks(scene,{owner:"s",index:animation.sequences.s.length})().objects.a;
  const halfway = smooth ? eased({ease:"smooth",ramp},.5) : .5;
  expect(final.opacity).toBeCloseTo(mode.includes("partial") ? .6 * (kind === "entr" ? halfway : 1-halfway) : .6);
  expect(final.show !== false).toBe(mode.includes("partial") || (kind === "entr") !== reverse);
});

test.each(["letters","words","exit","repeat","return","together","background","paragraph","group"])(
  "a filled label builds after its backing only for whole-shape staggered fades (%s)", mode => {
    const slide = page("s", ["box","label"]);
    const [box,label] = slide.sheet.items;
    const text = mode === "words" ? "a b c d" : "ABCD";
    label.content = {kind:"text",text};
    slide.drawing.targets.set("box",[box,label]);
    if (mode !== "group") slide.drawing.labels.set(box.id,text);
    const target = mode === "background" ? [node("bg")] : mode === "paragraph"
      ? [node("txEl",{},node("pRg",{st:"0",end:"0"}))] : [];
    const exit = mode === "exit", reverse = mode === "return", repeat = mode === "repeat";
    const fade = node("cTn",{id:"1",nodeType:"clickEffect",presetClass:exit?"exit":"entr",presetID:"10",
      ...(reverse && {autoRev:"1"}), ...(repeat && {repeatCount:"2000"})},
      ...(mode === "together" ? [] : [node("iterate",{type:mode==="words"?"wd":"lt"},node("tmAbs",{val:"200"}))]),
      node("animEffect",{filter:"fade",transition:exit?"out":"in"},node("cBhvr",{},
        node("cTn",{dur:"400"}),node("spTgt",{spid:"box"},...target))));
    const animation = structuredClone(emptyAnimation);
    builds(animation,slide,node("timing",{},fade));
    const frames = animation.sequences.s;
    const steps = frames.map(frame => animation.transitions[frame.id]);
    const first = steps[0].changes;
    if (["together","background","paragraph","group"].includes(mode)) {
      expect(frames).toHaveLength(1);
      expect(!!first.box).toBe(mode !== "paragraph");
      expect(!!first.label).toBe(mode !== "background");
      return;
    }
    expect(frames.map(frame => frame.automatic)).toEqual(reverse ? [false,true,true] : [false,true]);
    expect(Object.keys(first)).toEqual(["box"]);
    expect(first.box.show).toBe(!exit);
    expect(first.box.timing?.textSteps).toBeUndefined();
    expect(playbackDuration(steps[0])).toBe(reverse || repeat ? .8 : .4);
    if (reverse) expect(steps[1].changes.box).toMatchObject({show:true,timing:{ease:"cut"}});
    const last = steps[steps.length-1];
    expect(Object.keys(last.changes)).toEqual(["label"]);
    expect(last.changes.label.show).toBe(!exit);
    expect(last.changes.label.timing?.textSteps?.unit).toBe(mode === "words" ? "word" : "character");
    expect(playbackDuration(last)).toBe(reverse || repeat ? 2 : 1);
  });

test("the label waits for concurrent motion and its style switches keep their relative times", () => {
  const slide = page("s", ["other","box","label"]);
  const [,box,label] = slide.sheet.items;
  label.content = {kind:"text",text:"ABCD"};
  slide.drawing.labels.set(box.id,label.content.text);
  slide.drawing.targets.set(box.id,[box,label]);
  const motions = ["other","box"].map((spid,i) => node("cTn",{
    id:spid,nodeType:i?"withEffect":"clickEffect",presetClass:"entr",presetID:"10"},
    ...(i ? [node("iterate",{type:"lt"},node("tmAbs",{val:"200"}))] : []),
    node("animEffect",{filter:"fade",transition:"in"},node("cBhvr",{},
      node("cTn",{dur:i?"400":"700"}),node("spTgt",{spid})))));
  const bold = node("cTn",{id:"3",nodeType:"withEffect",presetClass:"emph"},
    node("stCondLst",{},node("cond",{delay:"250"})),node("set",{},node("cBhvr",{},
      node("cTn",{dur:"1"}),node("spTgt",{spid:"box"}),
      Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
      node("to",{},node("strVal",{val:"bold"}))));
  const animation = structuredClone(emptyAnimation);
  builds(animation,slide,node("timing",{},...motions,bold));
  const frames = animation.sequences.s;
  const steps = frames.map(frame => animation.transitions[frame.id]);
  expect(frames.map(frame => frame.automatic)).toEqual([false,true,true,true]);
  expect(steps.map(playbackDuration)).toEqual([.7,.25,0,.75]);
  expect(steps[0].changes.box.timing?.duration).toBe(.4);
  expect(steps[1].changes.label.timing?.textSteps?.fadeRange).toEqual([0,.25]);
  expect(steps[2].changes.label.style).toBeDefined();
  expect(steps[3].changes.label.timing?.textSteps?.fadeRange).toEqual([.25,1]);
});

test.each(["together","letters","exit","repeat","return","single"])(
  "style switches preserve a partial line fade and its neighboring ink (%s)", mode => {
    const slide = page("s", ["a"]);
    const label = slide.sheet.items[0];
    label.content = {kind:"text",text:"ABCD"};
    label.style = {...defaultCircle,fill:"#11335580",strokeWidth:1,stroke:"#111111",typography:defaultType};
    const show = mode !== "exit", reverse = mode === "return", repeat = mode === "repeat";
    const end = mode === "single" ? 2 : 3;
    const target = node("spTgt",{spid:"a"},node("txEl",{},node("charRg",{st:"1",end:String(end)})));
    const fade = node("cTn",{id:"1",nodeType:"clickEffect",presetClass:show?"entr":"exit",presetID:"10",
      ...(repeat && {repeatCount:"2000"}),...(reverse && {autoRev:"1"})},
      ...(mode === "together" ? [] : [node("iterate",{type:"lt"},node("tmAbs",{val:"200"}))]),
      node("animEffect",{filter:"fade"},node("cBhvr",{},node("cTn",{dur:"400"}),target)));
    const gap = mode === "together" || mode === "single" ? 0 : .2;
    const period = .4+gap;
    const marks = [250,repeat || reverse ? 910 : gap ? 410 : 310];
    const switches = marks.map((delay,i) => node("set",{},node("cBhvr",{},
      node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay:String(delay)}))),
      target,Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
      node("to",{},node("strVal",{val:i?"normal":"bold"}))));
    const animation = structuredClone(emptyAnimation);
    builds(animation,slide,node("timing",{},fade,node("cTn",{id:"2",nodeType:"withEffect",presetClass:"emph"},...switches)));
    const scene = {...emptyScene,animation,order:["s"],objectOrder:["a"],objects:{a:{...label,parent:"s"}}} as Scene;
    let elapsed = 0;
    for (const [i,frame] of animation.sequences.s.entries()) {
      expect(frame.automatic).toBe(i > 0);
      elapsed += frame.delay;
      const length = playbackDuration(animation.transitions[frame.id]);
      const pose = poseTracks(scene,{owner:"s",index:i+1});
      for (let n=1; length && n<24; n++) {
        const t = elapsed + length*n/24;
        const local = t < period ? t : reverse ? 2*period-t : t-period;
        const runs = pose(n/24).objects.a.style!.typography!.runs!;
        for (let j=0; j<4; j++) {
          const run = runs.find(r => r.start <= j && r.end > j)!;
          const selected = j >= 1 && j < end;
          const p = Math.max(0,Math.min(1,(local-gap*(j-1))/.4));
          const alpha = selected ? show ? p : 1-p : 1;
          expect(!!run.bold).toBe(selected && t*1000 >= marks[0] && t*1000 < marks[1]);
          expect(Math.abs(parseInt(run.fill!.slice(7),16) - alpha*128)).toBeLessThan(1);
          expect(Math.abs(parseInt(run.stroke!.slice(7) || "ff",16) - alpha*255)).toBeLessThan(1);
        }
      }
      elapsed += length;
    }
    expect(elapsed).toBeCloseTo(period*(repeat || reverse ? 2 : 1));
  });

test.each(["together","letters","exit","return","partial","character range"])(
  "a style switch interrupts only the selected paragraph’s fade (%s)", mode => {
    const slide = page("s", ["a"]);
    slide.sheet.items[0].content = {kind:"text", text:"First\nABCD\nLast"};
    const show = mode !== "exit", reverse = mode === "return", partial = mode === "partial";
    const together = mode === "together";
    const range = mode === "character range" ? node("charRg",{st:"6",end:"10"}) : node("pRg",{st:"1",end:"1"});
    const target = node("spTgt",{spid:"a"},node("txEl",{},range));
    const fade = node("cTn", {id:"1",nodeType:"clickEffect",presetClass:show ? "entr" : "exit",presetID:"10",
      ...(reverse && {autoRev:"1"}), ...(partial && {repeatCount:"1500"})},
      ...(together ? [] : [node("iterate",{type:"lt"},node("tmAbs",{val:"200"}))]),
      node("animEffect",{filter:"fade",transition:show?"in":"out"},node("cBhvr",{},
        node("cTn",{dur:together?"1000":"400"}),target)));
    const marks = reverse || partial ? [250,600,1300] : [250,600];
    const switches = marks.map((delay,i) => node("set",{},node("cBhvr",{},
      node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay:String(delay)}))),
      node("spTgt",{spid:"a"}),Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
      node("to",{},node("strVal",{val:i===1?"normal":"bold"}))));
    const animation = structuredClone(emptyAnimation);
    builds(animation,slide,node("timing",{},fade,node("cTn",{id:"2",nodeType:"withEffect",presetClass:"emph"},...switches)));
    const scene = {...emptyScene,animation,order:["s"],objectOrder:["a"],
      objects:{a:{...slide.sheet.items[0],parent:"s",style:{...defaultCircle,typography:defaultType}}}} as Scene;
    let elapsed = 0;
    const switchesAt = [];
    for (const [i,frame] of animation.sequences.s.entries()) {
      expect(frame.automatic).toBe(i > 0);
      elapsed += frame.delay;
      const step = animation.transitions[frame.id];
      if (step.changes.a.style) switchesAt.push(Math.round(elapsed*1000));
      const duration = playbackDuration(step);
      const sample = poseTracks(scene,{owner:"s",index:i+1});
      for (let n=0; n<=60; n++) {
        const t = elapsed + duration*n/60;
        // A zero-time repeat cut holds the old pose until the cut lands.
        if (partial && !duration && elapsed === 1 && n < 60) continue;
        const returning = reverse && elapsed >= 1;
        const entering = returning ? !show : show;
        const phase = elapsed < 1 ? t : t-1;
        const { paragraphs, reveal, show:visible } = sample(n/60).objects.a;
        expect(visible).not.toBe(false);
        expect(paragraphs).toEqual([1,expect.closeTo(entering ? phase : 1-phase, 7),1]);
        if (!together && phase > 1e-8 && phase < 1-1e-8) {
          expect(reveal?.rows).toEqual([[1,Number(!entering),1],[1,Number(entering),1]]);
          expect(reveal?.progress).toBeCloseTo(phase,7);
          expect(reveal?.textSteps?.offsets).toEqual([6,7,8,9,10]);
        }
      }
      elapsed += duration;
    }
    expect(elapsed).toBeCloseTo(reverse ? 2 : partial ? 1.5 : 1);
    expect(switchesAt).toEqual(marks);
  });

test.each(["repeat", "return", "fraction", "duration limit", "reverse exit"])(
  "each staggered fade pass includes every gap, with and without a formatting switch (%s)", mode => {
    const reverse = mode === "return" || mode === "reverse exit";
    const show = mode !== "reverse exit";
    const partial = mode === "fraction" || mode === "duration limit";
    const total = partial ? 2.5 : 2;
    for (const split of [false,true]) {
      const slide = page("s", ["a"]);
      slide.sheet.items[0].content = {kind:"text", text:"ABCD"};
      const limit = reverse ? {autoRev:"1"} : mode === "duration limit" ? {repeatDur:"2500"} : {repeatCount:String(total*1000)};
      const fade = node("cTn", {id:"1",nodeType:"clickEffect",presetClass:show ? "entr" : "exit",presetID:"10",...limit},
        node("iterate",{type:"lt",backwards:show?"0":"1"},mode === "fraction" ? node("tmPct",{val:"50000"}) : node("tmAbs",{val:"200"})),
        node("animEffect",{filter:"fade",transition:show?"in":"out"},node("cBhvr",{},
          node("cTn",{dur:"400"}),node("spTgt",{spid:"a"}))));
      const marks = !split ? [] : mode === "duration limit" ? [2300] : partial ? [250,1450,2300] : [250,1450];
      const switches = marks.map((delay,i) => node("set",{},node("cBhvr",{},
        node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay:String(delay)}))),
        node("spTgt",{spid:"a"}),Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
        node("to",{},node("strVal",{val:i===1?"normal":"bold"}))));
      const animation = structuredClone(emptyAnimation);
      builds(animation,slide,node("timing",{},fade,
        ...(split ? [node("cTn",{id:"2",nodeType:"withEffect",presetClass:"emph"},...switches)] : [])));
      const scene = {...emptyScene,animation,order:["s"],objectOrder:["a"],
        objects:{a:{...slide.sheet.items[0],parent:"s",style:{...defaultCircle,typography:defaultType}}}} as Scene;
      const frames = animation.sequences.s;
      if (!split) expect(frames).toHaveLength(1);
      let elapsed = 0;
      const switchesAt = [];
      for (const [i,frame] of frames.entries()) {
        expect(frame.automatic).toBe(i > 0);
        elapsed += frame.delay;
        const step = animation.transitions[frame.id], patch = step.changes.a;
        if (patch.style) switchesAt.push(Math.round(elapsed*1000));
        const duration = playbackDuration(step);
        const sample = poseTracks(scene,{owner:"s",index:i+1});
        for (let n=0; n<Math.round(duration*60); n++) {
          const local = (n+.5)/60, time = elapsed + local;
          const item = sample(local/duration).objects.a;
          const phase = reverse && time > 1 ? 2-time : time%1;
          const steps = item.reveal?.textSteps ?? patch.timing!.textSteps!;
          const entering = item.reveal ? !item.reveal.exiting : show;
          const p = item.reveal ? (entering ? item.reveal.progress : 1-item.reveal.progress)
            : linkProgress(patch.timing,local/duration,duration);
          for (let j=0; j<4; j++) {
            const unit = stepProgress(steps,j,p);
            const expected = Math.min(1,Math.max(0,(phase-(show?j:3-j)*.2)/.4));
            expect(entering ? unit : 1-unit).toBeCloseTo(show ? expected : 1-expected, 7);
          }
          expect(!!item.style?.typography?.runs?.[0]?.bold).toBe(marks.filter(ms => time*1000 >= ms).length%2 === 1);
        }
        elapsed += duration;
      }
      expect(elapsed).toBeCloseTo(total, 8);
      expect(switchesAt).toEqual(marks);
      const end = poseTracks(scene,{owner:"s",index:frames.length})().objects.a;
      if (partial) expect(end.reveal?.progress).toBeCloseTo(.5);
      else expect(end.show !== false).toBe(reverse ? !show : show);
    }
  });

test.each(["enter", "exit", "reverse words", "smooth", "other label", "at start", "start only"])(
  "format changes keep the staggered fade on one click (%s)", mode => {
    const slide = page("s", ["a","b"]);
    const words = mode === "reverse words";
    const text = words ? "one two three" : "A🌙C";
    for (const item of slide.sheet.items) item.content = {kind:"text", text};
    const show = mode !== "exit", target = mode === "other label" ? "b" : "a";
    const smooth = mode === "smooth";
    const fade = node("cTn", {id:"1", nodeType:"clickEffect", presetClass:show ? "entr" : "exit", presetID:"10",
      ...(smooth && {accel:"40000",decel:"60000"})},
      node("iterate",{type:words?"wd":"lt",backwards:words?"1":"0"},node("tmAbs",{val:"250"})),
      node("animEffect",{filter:"fade",transition:show?"in":"out"},node("cBhvr",{},
        node("cTn",{dur:"500"}),node("spTgt",{spid:"a"}))));
    const marks = mode === "start only" ? [0] : mode === "at start" ? [0,625] : mode === "other label" ? [875] : [125,625];
    const switches = marks.map((ms,i) => node("set",{},node("cBhvr",{},
      node("cTn",{dur:"1"},node("stCondLst",{},node("cond",{delay:String(ms)}))),
      node("spTgt",{spid:target}),Object.assign(node("attrName"),{textContent:"style.fontWeight"})),
      node("to",{},node("strVal",{val:i?"normal":"bold"}))));
    const animation = structuredClone(emptyAnimation);
    builds(animation,slide,node("timing",{},fade,
      node("cTn",{id:"2",nodeType:"withEffect",presetClass:"emph"},...switches)));
    const objects = Object.fromEntries(slide.sheet.items.map(item => [item.id,
      {...item,parent:"s",opacity:.6,style:{...defaultCircle,typography:defaultType}}]));
    const scene = {...emptyScene,animation,order:["s"],objectOrder:["a","b"],objects} as Scene;
    const changes = [];
    let elapsed = 0;
    for (const [i,frame] of animation.sequences.s.entries()) {
      expect(frame.automatic).toBe(i > 0);
      elapsed += frame.delay;
      const step = animation.transitions[frame.id];
      const duration = playbackDuration(step);
      if (step.changes[target]?.style) changes.push(Math.round(elapsed*1000));
      const sample = poseTracks(scene,{owner:"s",index:i+1});
      for (let n=0; n<=60; n++) {
        const t = elapsed + n/60 * duration;
        const p = smooth ? eased({ease:"smooth",ramp:[.4,.6]},t) : t;
        const {objects} = sample(n/60);
        const {reveal,opacity} = objects.a;
        expect(opacity).toBe(.6);
        if (mode !== "start only" && t > 0 && t < 1) {
          expect(reveal?.progress).toBeCloseTo(show ? p : 1-p, 7);
          expect(reveal?.textSteps?.offsets).toEqual(words ? [0,4,8,13] : [0,1,3,4]);
          for (let j=0; j<3; j++) {
            const unit = stepProgress(reveal!.textSteps!, j, show ? reveal!.progress : 1-reveal!.progress);
            expect(unit).toBeCloseTo(Math.min(1,Math.max(0,2*p-(words?2-j:j)/2)), 7);
          }
        }
        if (duration && n > 0 && n < 60) {
          const bold = objects[target].style?.typography?.runs?.[0]?.bold;
          expect(!!bold).toBe(marks.filter(ms => t*1000 >= ms).length === 1);
        }
      }
      elapsed += duration;
    }
    if (mode === "start only") {
      const step = animation.transitions[animation.sequences.s.at(-1)!.id];
      expect(step.changes.a.timing?.textSteps?.offsets).toEqual([0,1,3,4]);
      expect(step.changes.a.style).toBeUndefined();
    }
    expect(changes).toEqual(marks);
    expect(elapsed).toBeCloseTo(1,7);
    const end = poseTracks(scene,{owner:"s",index:animation.sequences.s.length})().objects.a;
    expect(end.show).toBe(show);
    expect(end.reveal).toBeUndefined();
  });

import { BuildClock } from "../src/api/import/build-clock";

test("a departure switch owns the original click and the path starts automatically without another delay", () => {
  const data = structuredClone(emptyAnimation);
  const clock = new BuildClock(data, "s");
  const frame = clock.advance(150, false);
  const moving = new Set(["a"]);
  const style = clock.styleKey(frame, ["a"], moving);
  expect(clock.styleKey(frame, ["a"], moving)).toBe(style);
  expect(data.sequences.s.map(f => [f.id, f.automatic, f.delay])).toEqual([[style,false,.15],[frame.id,true,0]]);
  expect(clock.styleKey(frame, ["b"], moving)).toBe(frame.id);
  data.transitions[frame.id].changes.a = {x:100,y:0,motion:{x:0,y:40},timing:{ease:"linear",duration:1}};
  clock.departures.set("a", {x:0,y:0});
  const next = clock.advance(650, true, frame);
  expect(next.delay).toBe(0);
  expect(data.transitions[frame.id].changes.a).toMatchObject({x:50,y:20});
  expect(clock.styleKey(next, ["a"], moving)).toBe(frame.id);
  expect(playbackDuration(data.transitions[next.id])).toBeCloseTo(.5);
});

test("a slide hold spans text switches without postponing the switch or shortening the click", () => {
  const data = structuredClone(emptyAnimation);
  const clock = new BuildClock(data, "s");
  const start = clock.advance(100, false);
  data.transitions[start.id].changes.s = {timing:{ease:"linear",duration:2}};
  data.transitions[start.id].changes.a = {x:100, motion:{x:0,y:0},timing:{ease:"linear",duration:1}};
  clock.departures.set("a", {x:0,y:0});
  const middle = clock.advance(350, true, start);
  const last = clock.advance(1600, true, middle);
  expect([start,middle,last].map(f => Math.round(1000 * playbackDuration(data.transitions[f.id])))).toEqual([250,1250,500]);
  expect(data.transitions[start.id].changes.a.x).toBeCloseTo(25);
  expect(data.transitions[middle.id].changes.a.x).toBe(100);
  expect(data.transitions[last.id].changes.a).toBeUndefined();
});
