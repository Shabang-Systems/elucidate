import { stepProgress } from "../src/api/cels/text-steps";
import { interpolateRunMetrics } from "../src/api/cels/run-metrics";
import { defaultLayout } from "../src/api/frame";
import { interpolateLine } from "../src/api/cels/line";
import { expect, test } from "bun:test";
import { publish, seek, selectAnimation, selectIndex, setDesk, studioReducer } from "../src/api/cels/studio";
import { emptyAnimation, entrance } from "../src/api/animation";
import { emptyScene } from "../src/api/scene";
import { setEmphasis, insertCel, removeCel, showAt, showGroupAt, showThroughout, splitCel, toggleParagraph } from "../src/api/cels/author";
import { browserEdit, previewScene } from "../src/api/cels/preview";
import { rebaseAnimation } from "../src/api/cels/rebase";
import { activeOpacity, emphasisActive, animationScopes, eased, linkTiming, playbackDuration } from "../src/api/cels/timing";
import { assignField, mergeFields, properties } from "../src/api/cels/values";
import { solveWidgets } from "../src/api/cels/solve";
import { defaultCircle, defaultText, defaultType } from "../src/api/style";
import { limits, unset } from "../src/api/cels/handles";
import { authorEdit } from "../src/api/cels/edit";

function document() {
  const slide = browserEdit(emptyScene, { type: "addSlide", id: "s", origin: { x: 0, y: 0 } });
  return browserEdit(slide, { type: "addObject", content: { kind: "rectangle" }, id: "a", origin: { x: 20, y: 10 }, width: 200, height: 100 });
}

test("inspecting an interval clears on scrub or keyframe navigation", () => {
  const animation = structuredClone(emptyAnimation);
  insertCel(animation, "s", 0);
  const cursor = { owner: "s", index: 1 };
  const ready = studioReducer(undefined, publish({ ...document(), animation }));
  const open = studioReducer(ready, seek({ ...cursor, inspect: true }));
  expect(open.inspect).toBe(1);
  expect(studioReducer(open, seek({ ...cursor, progress: 0.3 })).inspect).toBeUndefined();
  expect(studioReducer(open, seek(cursor)).inspect).toBeUndefined();
});

test("a slide is cel zero and moving a pose keeps the design unchanged", () => {
  const data = structuredClone(emptyAnimation);
  insertCel(data,"s",0);
  insertCel(data,"s",1).changes.a = { x: 180 };
  const base = { ...document(), animation: data };
  const cursor = { owner: "s", index: 1 };
  const studio = studioReducer(studioReducer(undefined, publish(base)), setDesk({ enabled: true, slide: "s" }));
  const edit = authorEdit({ type: "moveObjects", ids: ["a"], delta: { x: 10, y: 25 } }, cursor, studio)!;
  const next = browserEdit(base, edit);
  expect(next.objects.a).toMatchObject({ x: 20, y: 10 });
  expect(previewScene(next, cursor).objects.a).toMatchObject({ x: 30, y: 35 });
  expect(previewScene(next, { owner: "s", index: 2 }).objects.a).toMatchObject({ x: 180, y: 35 });
  expect(authorEdit({ type: "transform", ids: ["a"], action: "flipX" }, cursor, studio)).toBeUndefined();
});

test("disconnecting motion holds the previous pose until the destination", () => {
  const data = structuredClone(emptyAnimation);
  insertCel(data, "s", 0).changes.a = { x: 180, unlinked: true };
  const base = { ...document(), animation: data };
  const cursor = { owner: "s", index: 1 };
  expect(previewScene(base, cursor, 0.5).objects.a.x).toBe(20);
  expect(previewScene(base, cursor, 1).objects.a.x).toBe(180);
});

test("rapid append rebases over the preceding pose and keeps an explicit unpin", () => {
  const data = structuredClone(emptyAnimation);
  const t = insertCel(data, "s", 0);
  t.changes.a = { y: 12 };
  const key = data.sequences.s[0].id;
  const confirmed = structuredClone(data);
  confirmed.transitions[key].changes.a.x = 321;
  const updated = structuredClone(data);
  insertCel(updated,"s",1);
  unset(updated.transitions[key].changes.a, "y");
  const rebased = rebaseAnimation(data, updated, confirmed);
  expect(rebased.transitions[key].changes.a).toEqual({ x: 321 });
  expect(rebased.sequences.s.length).toBe(2);
});

test("deleting zero promotes the first settled pose without replaying its entrance", () => {
  const data = structuredClone(emptyAnimation);
  const scene = browserEdit(document(), { type:"addObject", content:{kind:"circle"}, id:"b", origin:{x:200,y:100}, width:80,height:80 });
  entrance(data,"s").changes.a = { y:40 };
  const first = insertCel(data,"s",0,false,"one");
  data.introduced.b = "one";
  first.changes.b = {x:300,timing:{ease:"linear",duration:.5}};
  first.morphs.push({from:"a",to:"b",mode:"move",unit:"textbox",matching:"position"});
  insertCel(data,"s",1,false,"two").changes.b = {y:170};
  removeCel(data,"s",0,scene);
  expect(data.transitions.s.changes.a).toEqual({y:40,show:false});
  expect(data.transitions.s.changes.b).toEqual({x:300});
  expect(data.introduced).toEqual({});
  expect(data.sequences.s.map(f=>f.id)).toEqual(["two"]);
  removeCel(data,"s",0,scene);
  removeCel(data,"s",0,scene);
  expect(data.transitions.s.changes.b).toEqual({x:300,y:170});
  expect(data.sequences.s).toBeUndefined();
});

test("splitting retains duration and click, and deleting a cel preserves introduced artwork", () => {
  const data = structuredClone(emptyAnimation);
  const end = insertCel(data,"s",0);
  expect(end.duration).toBe(0.6);
  end.ease = "linear";
  end.duration = 0.6;
  end.changes.a = { x: 120 };
  const initial = { ...document(), animation: data };
  const middle = previewScene(initial, {owner:"s",index:1}, 0.25);
  splitCel(data, "s", 1, 0.25, initial, middle);
  const [first, second] = data.sequences.s;
  expect([first.automatic, second.automatic]).toEqual([false, true]);
  expect(data.transitions[first.id].duration + end.duration).toBeCloseTo(0.6);
  expect(data.transitions[first.id].changes.a.x).toBe(45);
  data.introduced.a = second.id;
  removeCel(data,"s",2,initial);
  expect(data.introduced.a).toBe(first.id);
  removeCel(data,"s",1,initial);
  expect(data.introduced).toEqual({});
});

test("a group hide takes precedence over slide show while editing and after leaving the group", () => {
  const base = document();
  base.objects.a.groups = ["g"];
  const data = base.animation = structuredClone(emptyAnimation);
  showAt(data, "s", 0, ["a"], true);
  showAt(data, "g", 0, ["a"], false);
  const scopes = animationScopes(Object.values(base.objects), "s");
  expect([...scopes].flatMap(id => [...hiddenObjects(data, id, 0)])).toEqual(["a"]);
  for (const owner of ["s", "g"]) {
    expect(previewScene(base, { owner, index: 0 }).objects.a.show).toBe(false);
  }
  showAt(data, "g", 0, ["a"], true);
  expect(previewScene(base, { owner: "s", index: 0 }).objects.a.show).toBe(true);
  showAt(data, "s", 0, ["a"], false);
  expect(previewScene(base, { owner: "s", index: 0 }).objects.a.show).toBe(false);
});

test("Design visibility rewrites the whole track from birth without touching timing", () => {
  const data = structuredClone(emptyAnimation);
  insertCel(data, "s", 0, false, "birth").changes.a = { x: 50 };
  insertCel(data, "s", 1, false, "later").changes.a = { show: true, timing: { duration: 2 } };
  data.introduced.a = "birth";
  showAt(data, "s", 0, ["a"], true);
  showAt(data, "s", 1, ["a"], true, true);
  expect(data.transitions.s).toBeUndefined();
  const scene = { ...document(), animation: data };
  for (const visible of [false, true]) {
    showThroughout(data, "s", ["a"], visible);
    expect([0, 1, 2].map(index => previewScene(scene, { owner:"s", index }).objects.a.show))
      .toEqual([false, visible, visible]);
    expect(data.transitions.birth.changes.a.x).toBe(50);
    expect(data.transitions.later.changes.a.timing?.duration).toBe(2);
    expect(data.transitions.s).toBeUndefined();
  }
});

test("showing a group restores only the members hidden together on the latest key", () => {
  const data = structuredClone(emptyAnimation);
  insertCel(data, "s", 0, false, "first");
  insertCel(data, "s", 1, false, "second");
  insertCel(data, "s", 2, false, "third");
  data.introduced.future = "third";
  const members = ["a", "b", "c", "future"];
  showAt(data, "s", 0, ["a"], false);
  showGroupAt(data, "s", 1, members, false);
  expect([...hiddenObjects(data, "s", 1)]).toEqual(["a", "b", "c"]);
  showGroupAt(data, "s", 2, members, true);
  expect([...hiddenObjects(data, "s", 2)]).toEqual(["a"]);
  expect(data.transitions.second.changes.future).toBeUndefined();
});

test("a self-morph cannot accidentally show hidden text", () => {
  const data = structuredClone(emptyAnimation);
  showAt(data, "s", 0, ["a"], false);
  const step = insertCel(data, "s", 0);
  step.morphs.push({ from:"a", to:"a", mode:"move", matching:"content", unit:"word" });
  expect([...hiddenObjects(data, "s", 1)]).toEqual(["a"]);
  expect(previewScene({ ...document(), animation:data }, {owner:"s", index:1}).objects.a.show).toBe(false);
});

test("group visibility updates all members on one keyframe and preserves their other edits", () => {
  const data = structuredClone(emptyAnimation);
  const group = ["crop", "bar", "label"];
  const step = insertCel(data, "s", 0);
  step.changes.crop = { x: 45, opacity: .6 };
  insertCel(data, "s", 1);
  showAt(data, "s", 1, group, false);
  expect([...hiddenObjects(data, "s", 2)]).toEqual(group);
  expect(step.changes.crop).toEqual({ x: 45, opacity: .6, show: false });
  showAt(data, "s", 2, group, true);
  expect(hiddenObjects(data, "s", 2).size).toBe(0);
  expect([...hiddenObjects(data, "s", 1)]).toEqual(group);
  expect(data.sequences.s).toHaveLength(2);
});

test("temporal show preserves authored opacity, delay and later overrides", () => {
  const data = structuredClone(emptyAnimation);
  insertCel(data,"s",0).changes.a = { opacity: 0.4 };
  insertCel(data,"s",1);
  insertCel(data,"s",2).changes.a = { show: false };
  showAt(data,"s",2,["a"],true,true);
  const base = { ...document(), animation:data };
  const states = [0,1,2,3].map(index => previewScene(base, {owner:"s",index}).objects.a);
  expect(states.map(o=>o.show)).toEqual([false,false,true,false]);
  expect(states[2].opacity).toBe(0.4);
});

test("sparse handle edits preserve other nodes and all but the unlocked inset", () => {
  const patch = {};
  assignField(patch,"content.nodes.0.x", 0.3);
  const value = mergeFields({ content: { nodes: [{x:0,y:1},{x:1,y:0}] } }, patch);
  expect(value.content).toEqual({ nodes: [{x:0.3,y:1},{x:1,y:0}] });
  const insets = { padding: [1,2,3,4] };
  unset(insets,"padding.1");
  expect(insets.padding).toEqual({0:1,2:3,3:4});
});

test("easing is seekable in both directions and cut holds until the boundary", () => {
  const t = { ease: "cut" };
  expect(eased(t,0.99)).toBe(0);
  for (const ease of ["linear","spring","quadratic","glide","ease","ease-in","ease-out","bezier"]) {
    t.ease = ease;
    const forward = [0,0.3,0.9,1].map(p=>eased(t,p));
    expect(forward[0]).toBe(0);
    expect(forward[3]).toBe(1);
    expect([1,0.9,0.3,0].map(p=>eased(t,p))).toEqual(forward.reverse());
  }
});

test("four right arrows and two lefts preserve all four blank frames", () => {
  const slides = { viewport: {} };
  let studio = studioReducer(undefined, publish(document()));
  studio = studioReducer(studio, setDesk({ slide: "s", enabled: true }));
  for (const direction of [1, 1, 1, 1, -1, -1]) {
    const index = selectIndex({ studio, slides }) + direction;
    if (direction > 0) {
      const animation = structuredClone(selectAnimation({studio, slides}));
      insertCel(animation, "s", index - 1);
      studio = studioReducer(studio, publish({ ...studio.base, animation }));
    }
    studio = studioReducer(studio, seek({ owner: "s", index }));
  }
  expect(selectIndex({ studio, slides })).toBe(2);
  expect(selectAnimation({ studio, slides }).sequences.s).toHaveLength(4);
});

test("inserting a blank keyframe preserves the next pose and its timing", () => {
  const data = structuredClone(emptyAnimation);
  insertCel(data, "s", 0);
  const original = data.sequences.s[0];
  original.delay = 2;
  insertCel(data, "s", 0);
  expect(data.sequences.s[1]).toBe(original);
  expect(data.sequences.s[0].delay).toBe(0);
  removeCel(data, "s", 1, document());
  expect(data.sequences.s).toEqual([original]);
});

test("bullet visibility toggles one paragraph and preserves sibling opacity", () => {
  expect(toggleParagraph(undefined, 3, 1)).toEqual([1, 0, 1]);
  expect(toggleParagraph([0.25, 0], 3, 1)).toEqual([0.25, 1, 1]);
});

test("a first line fade starts at full visibility and leaves adjacent rows alone", () => {
  expect(mergeFields({}, { paragraphs: [1, 0, 1] }, 0.25).paragraphs).toEqual([1, 0.75, 1]);
});

test("rotation and arc starts cross zero along the short way, sweeps retain their size", () => {
  const a = { rotation: 350, arc: { start: 10, sweep: 30 } };
  const b = { rotation: 10, arc: { start: 350, sweep: 330 } };
  expect(mergeFields(a, b, 0.5)).toEqual({ rotation: 360, arc: { start: 0, sweep: 180 } });
  expect(mergeFields(a, b)).toEqual(b);
});

test("a reversing arrow keeps its length and pivots around a fixed endpoint", () => {
  const a = { ...document().objects.a, x: 0, y: 0, width: 150, height: 140,
    content: { kind: "path" as const, tool: "line" as const, closed: false, nodes: [{ x: 0, y: 0 }, { x: 1, y: 1 }] } };
  const b = { ...a, x: 360, y: -60, width: 1, height: 220, content: { ...a.content, nodes: [...a.content.nodes].reverse() } };
  const translated = interpolateLine(a, { ...a, x: 100, y: 50 }, .5)!;
  expect(translated.x).toBeCloseTo(50);
  expect(translated.y).toBeCloseTo(25);
  const mid = interpolateLine(a, b, 0.5)!;
  expect(Math.hypot(mid.width, mid.height)).toBeCloseTo((Math.hypot(150, 140) + Math.hypot(1, 220)) / 2);
  expect(mid.content.nodes[1]).toMatchObject({ x: 1, y: 0 });
  const pivot = interpolateLine(a, { ...b, x: 150, y: 140 }, 0.5)!;
  expect(pivot.x + pivot.width).toBeCloseTo(150);
  expect(pivot.y).toBeCloseTo(140);
});

test("a nested group turns and scales together while its neighbor stays still", () => {
  const scene = document();
  scene.objects.a.groups = ["outer"];
  for (const [id, x] of [["left", 0], ["right", 100]] as const) {
    scene.objects[id] = { parent: "s", x, y: 0, width: 20, height: 20, rotation: 0,
      groups: ["outer", "inner"], content: { kind: "circle" } };
    scene.objectOrder.push(id);
  }
  const animation = structuredClone(emptyAnimation);
  insertCel(animation, "s", 0);
  const step = entrance(animation, animation.sequences.s[0].id);
  step.changes.left = { x: 40, y: -110, width: 40, height: 40, rotation: 90 };
  step.changes.right = { x: 40, y: 90, width: 40, height: 40, rotation: 90 };
  const cursor = { owner: "s", index: 1 };
  const { left, right, a } = previewScene({ ...scene, animation }, cursor, 0.5).objects;
  expect(Math.hypot(right.x - left.x, right.y - left.y)).toBeCloseTo(150);
  expect(left.rotation).toBe(45);
  expect(a).toEqual(scene.objects.a);
  step.changes.left.x = 140;
  expect(previewScene({ ...scene, animation }, cursor, 0.5).objects.left.x).toBe(70);
});

test("Design drags translate the base and keyed group equally after reopen", () => {
  const base = document();
  base.objects.b = { ...base.objects.a, x: 120 };
  base.objectOrder.push("b");
  base.slides.s.children.push("b");
  const ids = ["a", "b"];
  for (const id of ids) base.objects[id].groups = ["g"];
  const animation = structuredClone(emptyAnimation);
  const first = insertCel(animation, "s", 0);
  first.changes.a = { x: 300, y: 300, rotation: -145 };
  first.changes.b = { x: 380, y: 330, rotation: -145 };
  insertCel(animation, "s", 1);
  const initial = studioReducer(undefined, publish({ ...base, animation }));
  const move = { type: "moveObjects" as const, ids, delta: { x: -80, y: 40 } };
  const cursor = { owner: "", index: 0 };
  expect(authorEdit(move, cursor, initial)).toEqual(move);
  for (const frame of animation.sequences.s) {
    const studio = studioReducer(initial, setDesk({ positions: { s: frame.id } }));
    const edit = authorEdit(move, cursor, studio)!;
    expect(edit).toEqual(move);
    const result = browserEdit(studio.base, edit, studio.positions);
    expect(result.objects.a).toMatchObject({ x: -60, y: 50 });
    expect(result.objects.b).toMatchObject({ x: 40, y: 50 });
    expect(result.animation?.transitions[animation.sequences.s[1].id].changes).toEqual({});
    const visible = previewScene(result, cursor, 1, studio.positions);
    expect(visible.objects.a).toMatchObject({ x: 220, y: 340, rotation: -145 });
    expect(visible.objects.b).toMatchObject({ x: 300, y: 370, rotation: -145 });
  }
});

test("motion, fades and text share one interval with independent easing", () => {
  const scene = document();
  scene.objects.b = { ...scene.objects.a, x: 360 };
  scene.objectOrder.push("b");
  scene.slides.s.children.push("b");
  const animation = structuredClone(emptyAnimation);
  const step = insertCel(animation, "s", 0);
  step.changes.a = { x: 220 };
  step.changes.b = { opacity: 0 };
  const cursor = { owner: "s", index: 1 };
  const at = (p: number) => previewScene({ ...scene, animation }, cursor, p).objects;
  expect(linkTiming(step, "a").ease).toBe("ease");
  expect(linkTiming(step, "b").ease).toBe("cut");
  expect(at(0.25).a.x).toBeCloseTo(45.83, 1);
  expect(at(0.25).b.opacity).toBe(0);
  step.changes.a.timing = { ease: "linear" };
  step.changes.b.timing = { ease: "bezier", curve: [0.42, 0, 1, 1] };
  expect(at(0.25).a.x).toBe(70);
  expect(at(0.5).b.opacity).toBeCloseTo(0.6846, 3);
  expect(at(0.25).b).not.toHaveProperty("timing");
  step.changes.a.timing.duration = 0.2;
  step.changes.b.timing = { ease: "linear", duration: 0.8 };
  expect(playbackDuration(step)).toBe(0.8);
  expect(at(0.5).a.x).toBe(220);
  expect(at(0.5).b.opacity).toBeCloseTo(0.5);
  step.changes.b.timing.duration = 0.6;
  step.changes.a.timing.ease = "cut";
  expect(playbackDuration(step)).toBe(0.6);
  step.changes.b.timing.ease = "cut";
  expect(playbackDuration(step)).toBe(0);
  expect(at(1).b.opacity).toBe(0);
  step.changes.a = { content: { text: "Edited" } };
  expect(linkTiming(step, "a").ease).toBe("ease");
});

test("locked distance and animated angle move a snapped center without changing the base", () => {
  const animation = structuredClone(emptyAnimation);
  const step = insertCel(animation,"s",0);
  const measure = {widget:"measure",a:"origin",b:"tip",distance:100,angle:0,x:150,y:100,locks:{distance:true,angle:true}};
  entrance(animation,"s").changes = {
    origin:{widget:"handle",x:100,y:100,locks:{x:true,y:true}},
    tip:{widget:"handle",x:200,y:100,object:"a",u:0.5,v:0.5,locks:{}},
    arc:measure,
  };
  step.changes.arc={...measure,angle:90};
  const base={...document(),animation};
  for (const t of [1,0.5,0,0.5]) {
    const box=previewScene(base,{owner:"s",index:1},t).objects.a;
    expect(box.x+box.width/2).toBeCloseTo(100+100*Math.cos(Math.PI*t/2));
    expect(box.y+box.height/2).toBeCloseTo(100+100*Math.sin(Math.PI*t/2));
  }
  expect(base.objects.a.x).toBe(20);
});

test("editing a bound target drives the other endpoint and persists across frames",()=>{
  const animation=structuredClone(emptyAnimation);
  const base={...document(),animation};
  base.objects.b={...base.objects.a};
  entrance(animation,"s").connect.push({id:"wire",source:"a",property:"x",target:"b",offset:40});
  insertCel(animation,"s",0).changes.b={x:120};
  insertCel(animation,"s",1);
  for (const index of [1,2]) {
    const {objects}=previewScene(base,{owner:"s",index});
    expect(objects.a.x).toBe(80);
    expect(objects.b.x).toBe(120);
  }
});

test("a single handle translates the path without touching its nodes", () => {
  const animation = structuredClone(emptyAnimation);
  entrance(animation,"s").changes = {
    tip:{widget:"handle",object:"a",u:0,v:0,x:70,y:60,locks:{x:true,y:true}},
  };
  const base={...document(),animation};
  base.objects.a.content={kind:"path",tool:"pen",closed:false,nodes:[{x:0,y:0},{x:1,y:1}]};
  const {content,x,y}=previewScene(base,{owner:"s",index:0}).objects.a;
  expect([x,y]).toEqual([70,60]);
  expect(content.kind==="path" && content.nodes).toEqual([{x:0,y:0},{x:1,y:1}]);
  expect(base.objects.a.content.nodes[0]).toEqual({x:0,y:0});
});

test("three paths crossing at one point offer one joint", async () => {
  const {crossings}=await import("../src/api/cels/crossings");
  const lines=[0,45,90].map(rotation=>({
    kind:"object" as const,id:String(rotation),rotation,x:10,y:20,width:200,height:2,
    content:{kind:"path" as const,tool:"line" as const,closed:false,nodes:[{x:0,y:.5},{x:1,y:.5}]},
  }));
  const origin={x:10,y:20};
  expect(crossings(lines.slice(0,1),origin,1)).toHaveLength(0);
  for (const zoom of [.2,1,4]) {
    const hits=crossings(lines,origin,zoom);
    expect(hits).toHaveLength(1);
    expect(hits[0].points).toHaveLength(3);
    expect(hits[0].x).toBeCloseTo(100);
    expect(hits[0].y).toBeCloseTo(1);
  }
});

test("two handles rotate and scale around the stationary endpoint",()=>{
  const animation=structuredClone(emptyAnimation);
  entrance(animation,"s").changes={
    a0:{widget:"handle",object:"a",u:0,v:.5,x:20,y:60,locks:{}},
    a1:{widget:"handle",object:"a",u:1,v:.5,x:20,y:460,locks:{x:true,y:true}},
  };
  const base={...document(),animation};
  base.objects.a.content={kind:"path",tool:"pen",closed:false,nodes:[{x:0,y:.5,handle:{x:.2,y:.3}},{x:1,y:.5}]};
  const pose=previewScene(base,{owner:"s",index:0}).objects.a;
  expect(pose.content).toEqual(base.objects.a.content);
  expect(pose.rotation).toBeCloseTo(90);
  expect(pose.width).toBeCloseTo(400);
  expect(pose.height).toBeCloseTo(200);
  expect(pose.x+pose.width/2).toBeCloseTo(20);
  expect(pose.y+pose.height/2).toBeCloseTo(260);
});

test("Design uses the displayed slide's pinned span even when another slide owns the animation cursor", () => {
  const animation=structuredClone(emptyAnimation);
  entrance(animation,"s").changes={
    top:{widget:"handle",x:120,y:10,locks:{x:true,y:true}},
    tip:{widget:"handle",x:120,y:60,locks:{}},
    hook:{widget:"handle",object:"a",u:.5,v:.5,x:120,y:60,locks:{}},
    rope:{widget:"measure",a:"top",b:"tip",x:120,y:35,distance:50,angle:90,locks:{distance:true,angle:true}},
    join:{widget:"measure",a:"tip",b:"hook",x:120,y:60,distance:0,angle:0,locks:{distance:true}},
  };
  insertCel(animation,"s",0,false,"lift").changes.a={y:330};
  const base={...document(),animation};
  const shown=previewScene(base,{owner:"other",index:0},1,{s:"lift"});
  expect(shown.objects.a.y).toBeCloseTo(10);
});

test("Design preserves a drag from the second handle on a free rigid pair at frame zero", () => {
  const animation=structuredClone(emptyAnimation);
  const base={...document(),animation};
  base.objects.b={...base.objects.a,x:320};
  base.objectOrder.push("b");
  entrance(animation,"s").changes={
    left:{widget:"handle",object:"a",u:.5,v:.5,x:120,y:60,locks:{}},
    right:{widget:"handle",object:"b",u:.5,v:.5,x:420,y:60,locks:{}},
    bridge:{widget:"measure",a:"left",b:"right",x:270,y:60,distance:300,angle:0,locks:{distance:true,angle:true}},
  };
  const edited=browserEdit(base,{type:"moveObjects",ids:["b"],delta:{x:0,y:75}});
  const shown=previewScene(edited,{owner:"",index:0});
  expect(shown.objects.a.y).toBeCloseTo(85);
  expect(shown.objects.b.y).toBeCloseTo(85);
  expect(edited.animation?.transitions.s.changes.a).toBeUndefined();
});

test("the HTML morph consumes Hello even with Show keyed on both endpoints", () => {
  const base = document();
  base.objects.a.content = { kind: "html", source: "<main>Hello</main>" };
  base.objects.b = { ...base.objects.a, content: { kind: "html", source: "<main>Goodbye</main>" } };
  base.objectOrder.push("b");
  base.slides.s.children.push("b");
  const animation = base.animation = structuredClone(emptyAnimation);
  entrance(animation, "s").changes.b = { show: false };
  const step = insertCel(animation, "s", 0);
  step.changes = { a: { show: true }, b: { show: true } };
  step.morphs.push({ from: "a", to: "b", mode: "morph", unit: "textbox", matching: "position" });
  const cursor = { owner: "s", index: 1 };
  expect(playbackDuration(step)).toBeGreaterThan(0);
  expect(previewScene(base, cursor).objects.a.show).toBe(false);
  expect(previewScene(base, cursor).objects.b.show).toBe(true);
  showThroughout(animation, "s", ["b"], false);
  expect(previewScene(base, cursor).objects.b.show).toBe(false);
  expect([...hiddenObjects(animation, "s", 1)]).toEqual(["b"]);
  step.morphs[0].copy = true;
  expect(previewScene(base, cursor).objects.a.show).toBe(true);
});

test("new objects can use emphasis without a source file and keep independent edits", () => {
  const data = structuredClone(emptyAnimation);
  const step = insertCel(data, "s", 0, false, "cue");
  setEmphasis(step, "a", "temporaryOpacity", .35);
  expect(linkTiming(step, "a")).toEqual({ease:"linear",duration:.6,temporaryOpacity:.35});
  const base = { ...document(), animation: data };
  const cursor = {owner:"s",index:1};
  expect(previewScene(base, cursor, .5).objects.a.opacity).toBeCloseTo(.35);
  expect(previewScene(base, cursor).objects.a.opacity ?? 1).toBe(1);
  setEmphasis(step, "a", "hue", 120);
  expect(step.changes.a.timing).toEqual({ease:"linear",duration:.6,hue:120});
  setEmphasis(step, "a");
  expect(step.changes).toEqual({});
  step.changes.a = {x:30, timing:{ease:"ease",duration:2,offset:.3}};
  setEmphasis(step, "a", "blinks", 2);
  expect(data.sequences.s).toHaveLength(1);
  expect(Object.keys(data.transitions)).toEqual(["cue"]);
  expect(step.changes.a).toEqual({x:30,timing:{ease:"ease",duration:2,offset:.3,blinks:2}});
  expect(playbackDuration(step)).toBeCloseTo(2.3);
  setEmphasis(step, "a");
  expect(step.changes.a).toEqual({x:30,timing:{ease:"ease",duration:2,offset:.3}});
});

test("a template captures text from the current keyframe without changing earlier text", () => {
  const animation = structuredClone(emptyAnimation);
  insertCel(animation, "s", 0);
  const slide = browserEdit(document(), { type: "addObject", id: "label", origin: { x: 200, y: 120 },
    width: 420, height: 80, content: { kind: "text", text: "First" } });
  const cursor = { owner: "s", index: 1 };
  const edited = browserEdit({ ...slide, animation }, { type: "pose", ...cursor,
    edit: { type: "setText", id: "label", text: "Second" } });
  const saved = browserEdit(edited, { type: "saveTemplate", id: "label", name: "Heading" },
    { s: animation.sequences.s[0].id }, cursor);
  expect(saved.library?.templates[0].objects[0][1].content).toMatchObject({ text: "Second" });
  expect(saved.objects.label.content).toMatchObject({ text: "First" });
  expect(previewScene(saved, cursor).objects.label.content).toMatchObject({ text: "Second" });
  expect(saved.animation).toEqual(edited.animation);
});

test("slide templates replay from their initial pose with independent keys and intact routes", () => {
  const animation = structuredClone(emptyAnimation);
  animation.slideLinks = { edge: { from: "s", to: "dest", automatic: false, delay: 0 } };
  const step = insertCel(animation, "s", 0);
  step.changes.a = { x: 800 };
  step.changes.point = { widget: "handle", x: 20, y: 10, object: "a", u: 0, v: 0, locks: {} };
  const base = browserEdit({ ...document(), animation }, { type: "addSlide", id: "dest", origin: { x: 2500, y: 0 } });
  const saved = browserEdit(base, { type: "saveTemplate", id: "s", name: "Motion" }, {}, { owner: "s", index: 1 });
  const after = browserEdit(saved, { type: "applyTemplate", id: "dest", name: "Motion" });
  const id = after.slides.dest.children[0];
  const data = after.animation!;
  const key = data.sequences.dest[0].id;
  expect(key).not.toBe(data.sequences.s[0].id);
  expect(data.slideLinks).toEqual(animation.slideLinks);
  expect(after.objects[id].x).toBe(20);
  expect(previewScene(after, { owner: "dest", index: 1 }).objects[id].x).toBe(800);
  expect(Object.values(data.transitions[key].changes).find(c => c.widget)?.object).toBe(id);
});

test("Design adjusts sparse property keys on both sides and preserves an introduction", () => {
  const animation = structuredClone(emptyAnimation);
  const first = insertCel(animation, "s", 0);
  insertCel(animation, "s", 1);
  const last = insertCel(animation, "s", 2);
  first.changes.a = { rotation: 45, timing: { ease: "linear" } };
  last.changes.a = { rotation: 90, opacity: .25 };
  const positions = { s: animation.sequences.s[1].id };
  const edited = browserEdit({ ...document(), animation },
    { type: "setPlacement", id: "a", field: "rotation", value: 65 }, positions);
  expect(edited.objects.a.rotation).toBe(20);
  const keys = animation.sequences.s.map(f => edited.animation!.transitions[f.id].changes);
  expect(keys).toEqual([{ a: { rotation: 65, timing: { ease: "linear" } } }, {}, { a: { rotation: 110, opacity: .25 } }]);
  const added = browserEdit(edited, { type: "addObject", id: "t", origin: { x: 20, y: 10 },
    width: 200, height: 100, content: { kind: "text", text: "Old" } }, positions);
  const revised = browserEdit(added, { type: "setText", id: "t", text: "New" }, { s: animation.sequences.s[2].id });
  expect(revised.animation!.introduced.t).toBe(positions.s);
  expect(revised.animation!.transitions).toEqual(edited.animation!.transitions);
  expect(previewScene(revised, { owner: "s", index: 1 }).objects.t.show).toBe(false);
  expect(previewScene(revised, { owner: "s", index: 2 }).objects.t.content).toMatchObject({ text: "New" });
});

test("defaults follow the tool and never change earlier instances", () => {
  let scene = browserEdit(document(), { type: "setPlacement", id: "a", field: "opacity", value: .45 });
  scene = browserEdit(scene, { type: "saveTemplate", id: "a", name: "Tint" });
  scene = browserEdit(scene, { type: "setDefaultTemplate", kind: "rectangle", name: "Tint" });
  const add = { type: "addObject", origin: { x: 50, y: 70 }, width: 80, height: 80 } as const;
  scene = browserEdit(scene, { ...add, id: "b", content: { kind: "rectangle" } });
  scene = browserEdit(scene, { ...add, id: "c", content: { kind: "circle" } });
  scene = browserEdit(scene, { type: "removeTemplate", kind: "rectangle", name: "Tint" });
  scene = browserEdit(scene, { ...add, id: "d", content: { kind: "rectangle" } });
  expect(scene.objects.b).toMatchObject({ opacity: .45, width: 80, height: 80 });
  expect(scene.objects.c.opacity ?? 1).toBe(1);
  expect(scene.objects.d.opacity ?? 1).toBe(1);
  expect(scene.library?.defaults?.rectangle).toBeUndefined();
});

import { hiddenObjects } from "../src/api/cels/author";

test("explicit hides persist across unrelated builds until shown or consumed", () => {
  const data = structuredClone(emptyAnimation);
  insertCel(data, "s", 0, false, "first");
  insertCel(data, "s", 1, false, "second");
  data.introduced.future = "second";
  data.transitions.first.changes.label = { show:false };
  expect([...hiddenObjects(data, "s", 0)]).toEqual([]);
  expect([...hiddenObjects(data, "s", 1)]).toEqual(["label"]);
  expect([...hiddenObjects(data, "s", 2)]).toEqual(["label"]);
  data.transitions.second.changes.label = { show:true };
  expect([...hiddenObjects(data, "s", 2)]).toEqual([]);
  data.transitions.second.changes.label = { show:false };
  data.transitions.second.morphs.push({ from:"label", to:"future", mode:"move", matching:"position", unit:"textbox" });
  expect([...hiddenObjects(data, "s", 2)]).toEqual([]);
});

test("first crop and spacing keys interpolate from their displayed defaults", () => {
  expect(mergeFields({}, { crop:[.2,-.1,.3,0] }, .5).crop).toEqual([.1,-.05,.15,0]);
  expect(mergeFields({font:"Arial",size:40}, {letterSpacing:2}, .5).letterSpacing).toBe(1.25);
});

import { propertyLink } from "../src/api/cels/property-links";

test("pins preserve the initial gap and reject cycles or a second driver on any later build", () => {
  const data = structuredClone(emptyAnimation);
  const layer = { x:10, y:0, width:40, height:20, parent:"s", content:{kind:"rectangle" as const} };
  const objects = { a:layer, b:{...layer,x:80}, c:{...layer,x:100} };
  const a = { id:"p", object:"a", property:"x", start:"s", owner:"s", x:0, y:0 };
  const b = { ...a, id:"q", object:"b" };
  const c = { ...a, id:"r", object:"c" };
  const step = insertCel(data, "s", 0);
  const link = propertyLink(data, 0, objects, a, b)!;
  expect(link.offset).toBe(70);
  step.connect.push(link);
  expect(propertyLink(data, 0, objects, c, b)).toBeUndefined();
  expect(propertyLink(data, 0, objects, b, a)).toBeUndefined();
  expect(propertyLink(data, 0, objects, b, { ...c, property:"style.fill" })).toBeUndefined();
  expect(propertyLink(data, 0, objects, b, c)?.offset).toBe(20);
});

test("tracking pins read automatic spacing and accept negative offsets", () => {
  const data = structuredClone(emptyAnimation);
  const layer = {x:0,y:0,width:100,height:40,parent:"s",content:{kind:"text" as const,text:"abc"}};
  const objects = {
    a:{...layer,style:{...defaultText, typography:{...defaultType,size:40}}},
    b:{...layer,style:{...defaultText, typography:{...defaultType,size:80}}},
  };
  const pin = {id:"a",object:"a",property:"style.typography.letterSpacing",owner:"s",start:"s",x:0,y:0};
  const link = propertyLink(data,0,objects,pin,{...pin,id:"b",object:"b"})!;
  expect(link.offset).toBe(.5);
  entrance(data,"s").connect.push({...link,offset:-1});
  for (const size of [40,80]) {
    objects.a.style.typography.size = size;
    solveWidgets(data,"s",0,objects);
    expect(objects.b.style.typography).toMatchObject({letterSpacing:size/80-1});
    expect(objects.a.style.typography).not.toHaveProperty("letterSpacing");
  }
  expect(limits(pin.property)).toEqual([-1024,1024]);
  expect(limits("style.radius")).toEqual([0,10000]);
  expect(limits("style.blur")).toEqual([0,100]);
  expect(limits("style.depth")).toEqual([0,100]);
});

test("Animate applies an object template at key 3 without rewriting prior keys", () => {
  const animation = structuredClone(emptyAnimation);
  for (let i = 0; i < 3; i++) insertCel(animation, "s", i);
  const base = { ...document(), animation };
  const source = browserEdit(base, { type: "setPlacement", id: "a", field: "opacity", value: .4 });
  const { library } = browserEdit(source, { type: "saveTemplate", id: "a", name: "Dim" });
  const cursor = { owner: "s", index: 3 };
  const studio = studioReducer(undefined, setDesk({ enabled: true, slide: "s" }));
  const edit = authorEdit({ type: "applyTemplate", id: "a", name: "Dim" }, cursor, studio);
  expect(edit?.type).toBe("pose");
  const result = browserEdit({ ...base, library }, edit!);
  for (const index of [0, 1, 2, 3]) {
    expect(previewScene(result, { owner: "s", index }).objects.a.opacity ?? 1).toBe(index === 3 ? .4 : 1);
  }
});

test("a plain object template restores omitted defaults at the active key", () => {
  const animation = structuredClone(emptyAnimation);
  insertCel(animation, "s", 0);
  const base = browserEdit({ ...document(), animation }, { type: "saveTemplate", id: "a", name: "Plain" });
  const tinted = browserEdit(base, { type: "setStyle", styles: {
    a: { ...defaultCircle, gradient: { kind: "linear", color: "#112233", angle: 45 } },
  } });
  Object.assign(tinted.objects.a, { rotation: 40, opacity: .3 });
  const result = browserEdit(tinted, {
    type: "pose", owner: "s", index: 1, edit: { type: "applyTemplate", id: "a", name: "Plain" },
  });
  const saved = JSON.parse(JSON.stringify(result));
  const original = previewScene(saved, { owner: "s", index: 0 }).objects.a;
  expect(original).toMatchObject({ rotation: 40, opacity: .3, style: { gradient: { angle: 45 } } });
  const restored = previewScene(saved, { owner: "s", index: 1 }).objects.a;
  expect(restored).toMatchObject({ rotation: 0, opacity: 1 });
  expect(restored.style?.gradient ?? null).toBeNull();
});

test("slide templates clear keyed gradients without leaking prior geometry", () => {
  const animation = structuredClone(emptyAnimation);
  for (let i = 0; i < 2; i++) insertCel(animation, "s", i);
  const base = browserEdit({ ...document(), animation }, {type:"saveTemplate", id:"s", name:"Plain"});
  const radial = {kind:"radial" as const, color:"#112233", focus:[.3,.2] as [number,number]};
  const linear = {kind:"linear" as const, color:"#112233", angle:15};
  base.slides.s.gradient = radial;
  base.slides.s.opacity = .5;
  base.slides.s.background = "#112233";
  const keyed = browserEdit(base, {type:"pose", owner:"s", index:1, edit:{type:"setGradient", id:"s", gradient:linear}});
  const result = browserEdit(keyed, {type:"pose", owner:"s", index:2, edit:{type:"applyTemplate", id:"s", name:"Plain"}});
  const saved = JSON.parse(JSON.stringify(result));
  const gradients = [0,1,2].map(index => previewScene(saved, {owner:"s",index}).slides.s.gradient ?? null);
  expect(gradients).toEqual([radial, linear, null]);
  expect(previewScene(saved, {owner:"s", index:1}).slides.s).toMatchObject({opacity:.5, background:"#112233"});
  expect(previewScene(saved, {owner:"s", index:2}).slides.s).toMatchObject({opacity:1, background:"#FFFFFF"});
});

test("a slide template uses its opening key over the base fill when inserted", () => {
  const animation = structuredClone(emptyAnimation);
  insertCel(animation, "s", 0);
  insertCel(animation, "dest", 0);
  const base = browserEdit({ ...document(), animation }, { type: "addSlide", id: "dest", origin: { x: 2500, y: 0 } });
  const source = browserEdit(base, { type: "pose", owner: "s", index: 0,
    edit: { type: "setBackground", id: "s", color: "#A0EEC0" } });
  const target = browserEdit(source, { type: "setBackground", id: "dest", color: "#B9314F" });
  const saved = browserEdit(target, { type: "saveTemplate", id: "s", name: "Mint" });
  const result = browserEdit(saved, { owner: "dest", index: 1, type: "pose",
    edit: { type: "applyTemplate", id: "dest", name: "Mint" } });
  expect([0, 1, 2].map(index => previewScene(result, { owner: "dest", index }).slides.dest.background))
    .toEqual(["#B9314F", "#A0EEC0", "#A0EEC0"]);
});

test("an animated slide template inserts its builds after the playhead", () => {
  const animation = structuredClone(emptyAnimation);
  insertCel(animation, "s", 0).changes.a = { x: 940 };
  for (let i = 0; i < 4; i++) insertCel(animation, "dest", i);
  const cursor = { owner: "dest", index: 3 };
  const base = browserEdit({ ...document(), animation }, { type: "addSlide", id: "dest", origin: { x: 2500, y: 0 } });
  const saved = browserEdit(base, { type: "saveTemplate", id: "s", name: "Motion" });
  const result = browserEdit(saved, { ...cursor, type: "pose", edit: { type: "applyTemplate", id: "dest", name: "Motion" } });
  const id = result.slides.dest.children[0];
  expect(result.animation!.sequences.dest[4]).toEqual(animation.sequences.dest[3]);
  expect(previewScene(result, { ...cursor, index: 2 }).objects[id].show).toBe(false);
  expect(previewScene(result, cursor).objects[id].x).toBe(20);
  expect(previewScene(result, { ...cursor, index: 4 }).objects[id].x).toBe(940);
});

test("framed drag keys only the offset and Design detaches at the displayed origin", () => {
  const scene = document();
  scene.objects.f = { ...scene.objects.a, content: { kind: "frame", layout: defaultLayout } };
  scene.objectOrder.unshift("f");
  scene.objects.a.frame = "f";
  scene.slides.s.children.unshift("f");
  const data = scene.animation = structuredClone(emptyAnimation);
  insertCel(data, "s", 0, "first").ease = "linear";
  insertCel(data, "s", 1, "second").changes.f = { x: 130 };
  const key = { owner: "s", index: 1 };
  const move = { type: "moveObject" as const, id: "a", origin: { x: 520, y: 210 }, pointer: { x: 550, y: 215 } };
  const changed = browserEdit(scene, { type: "pose", ...key, edit: move });
  expect(previewScene(changed, { owner: "s", index: 0 }).objects.a.x).toBe(20);
  expect(previewScene(changed, key, .5).objects.a.x).toBeCloseTo(270);
  expect(previewScene(changed, key).objects.a).toMatchObject({ frame: "f", x: 520, y: 210 });
  expect(previewScene(changed, { owner: "s", index: 2 }).objects.a.x).toBe(630);
  const both = browserEdit(changed, { type: "pose", ...key,
    edit: { type: "moveObjects", ids: ["a", "f"], delta: { x: 30, y: 0 } } });
  expect(previewScene(both, key).objects.a.x).toBe(550);
  const detached = browserEdit(changed, move, { s: "first" }, key);
  const end = previewScene(detached, key).objects.a;
  expect(end.frame).toBeUndefined();
  expect(end.x).toBe(520);
});

test("separate emphasis can finish before a move starts and rejoin its timing", () => {
  const data = structuredClone(emptyAnimation);
  const step = insertCel(data, "s", 0, false, "cue");
  const motion = {ease:"linear",duration:1,offset:1};
  step.changes.a = { x:120, timing:motion };
  setEmphasis(step, "a", "temporaryOpacity", .4, true);
  const patch = step.changes.a;
  patch.emphasisTiming = { ...patch.emphasisTiming!, offset:.1, duration:.5 };
  const base = { ...document(), animation:data };
  const cursor = { owner:"s", index:1 };
  expect(previewScene(base, cursor, .2).objects.a).toMatchObject({x:20, opacity:.4});
  expect(previewScene(base, cursor, .75).objects.a.x).toBe(70);
  expect(previewScene(base, cursor, .75).objects.a.opacity ?? 1).toBe(1);
  setEmphasis(step, "a", "blinks", 3);
  expect(patch.emphasisTiming).toEqual({ease:"linear",duration:.5,offset:.1,blinks:3});
  expect(patch.timing).toEqual(motion);
  patch.emphasisTiming!.duration = 3;
  expect(playbackDuration(step)).toBe(3.1);
  setEmphasis(step, "a", "blinks", 3, false);
  expect(patch).toEqual({ x:120, timing:{...motion,blinks:3} });
  setEmphasis(step, "a", "hue", 45, true);
  setEmphasis(step, "a");
  expect(patch).toEqual({ x:120, timing:motion });
});

test("frame templates translate every descendant once and keep foreground siblings above them", () => {
  const base = document();
  const frame = { kind:"frame" as const, layout:defaultLayout };
  const item = base.objects.a;
  base.objects.a = { ...item, content:frame };
  base.objects.inner = { ...item, x:25, y:20, frame:"a", content:frame };
  base.objects.label = { ...item, x:32, y:24, frame:"inner" };
  base.objects.target = { ...item, x:820, y:310, content:frame };
  base.objects.front = { ...item };
  base.objectOrder = base.slides.s.children = ["a","inner","label","target","front"];
  const saved = browserEdit(base, {type:"saveTemplate", id:"a", name:"Nested"});
  const after = browserEdit(saved, {type:"applyTemplate", id:"target", name:"Nested"});
  const [, , , , inner, label, front] = after.objectOrder;
  expect(front).toBe("front");
  expect(after.slides.s.children).toEqual(after.objectOrder);
  expect(after.objects[inner]).toMatchObject({ x:825, y:320, frame:"target" });
  expect(after.objects[label]).toMatchObject({ x:832, y:324, frame:inner });
  expect(saved.objects.label).toMatchObject({ x:32, y:24, frame:"inner" });
});

test("frame templates carry nested offsets once and keep the captured pose without new builds", () => {
  const base = document();
  const item = base.objects.a;
  const content = { kind: "frame" as const, layout: defaultLayout };
  base.objects.a = { ...item, content };
  base.objects.inner = { ...item, x: 25, y: 20, frame: "a", content };
  base.objects.label = { ...item, x: 32, y: 24, frame: "inner", content: { kind: "text", text: "Wide" } };
  base.objects.target = { ...item, x: 820, y: 310, content };
  base.objectOrder = base.slides.s.children = ["a", "inner", "label", "target"];
  const animation = structuredClone(emptyAnimation);
  const step = insertCel(animation, "s", 0);
  step.changes.inner = { frameOffset: [10, 20] };
  step.changes.label = { frameOffset: [16, 8], stretch: [1.5, 1], paragraphs: [0] };
  const saved = browserEdit({ ...base, animation }, { type: "saveTemplate", id: "a", name: "Wide" }, {},
    { owner: "s", index: 1 });
  const apply = { type: "applyTemplate" as const, id: "target", name: "Wide" };
  const once = browserEdit(saved, apply);
  const twice = browserEdit(once, apply);
  for (const scene of [once, twice]) {
    const [, , , , inner, label] = scene.objectOrder;
    expect(scene.animation!.sequences.s).toEqual(animation.sequences.s);
    expect(Object.keys(scene.animation!.transitions.s.changes)).toEqual([inner, label]);
    expect(scene.objects[label]).toMatchObject({ x: 832, y: 324 });
    for (const index of [0, 1]) {
      const pose = previewScene(scene, { owner: "s", index });
      expect(pose.objects[label]).toMatchObject({ x: 858, y: 352, stretch: [1.5, 1], paragraphs: [0] });
    }
  }
});

test("text templates fit whole and mixed styles to destination characters", () => {
  const style = { ...defaultText, typography: { ...defaultType, runs: [{ start: 0, end: 3, bold: true, fill: "#B9314F" }] } };
  const source = { ...document().objects.a, content: { kind: "text" as const, text: "ABC" }, style };
  const target = { ...source, content: { ...source.content, text: "🦦é" } };
  const scene = { ...document(), objects: { a: source, b: target }, objectOrder: ["a", "b"] };
  const apply = { type: "applyTemplate", id: "b", name: "Title" } as const;
  const save = { type: "saveTemplate", id: "a", name: "Title" } as const;
  for (const text of ["", "Longer title"]) {
    const saved = browserEdit({ ...scene, objects: { a: source, b: { ...target, content: { ...target.content, text } } } }, save);
    const result = browserEdit(saved, apply).objects.b;
    expect(result.content).toMatchObject({ text });
    if (text) expect(result.style?.typography?.runs?.[0].end).toBe(text.length);
    else {
      expect(result.style).toMatchObject({ fill: "#B9314F", typography: { face: "bold" } });
      expect(result.style?.typography?.runs).toBeUndefined();
    }
  }
  const mixed = { ...style, typography: { ...defaultType, runs: [
    { start: 0, end: 1, bold: true }, { start: 1, end: 2, italic: true }, { start: 2, end: 3, underline: true },
  ] } };
  const saved = browserEdit({ ...scene, objects: { a: { ...source, style: mixed }, b: target } }, save);
  expect(browserEdit(saved, apply).objects.b.style?.typography?.runs).toEqual([
    { start: 0, end: 2, bold: true }, { start: 2, end: 4, italic: true },
  ]);
});

test("only free auto-sized text takes measured template and typography dimensions", () => {
  const animation = structuredClone(emptyAnimation);
  insertCel(animation, "s", 0);
  const layer = { ...document().objects.a, width: 108, height: 72 };
  const a = { ...layer, content: { kind: "text" as const, text: "Short", autoSize: true } };
  const b = { ...a, content: { ...a.content, autoSize: false } };
  const c = { ...a, frame: "frame" };
  const frame = { ...layer, content: { kind: "frame" as const, layout: defaultLayout } };
  const base = { ...document(), animation, objects: { a, b, c, frame }, objectOrder: ["frame", "a", "b", "c"] };
  const size: [number, number] = [297, 150];
  const style = { ...defaultText, typography: { ...defaultType, size: 120 } };
  const styled = browserEdit(base, { type: "setStyle", styles: { a: style, b: style, c: style }, sizes: { a: size, b: size, c: size } });
  expect(styled.objects.a).toMatchObject({ width: 297, height: 150 });
  for (const id of ["b", "c"]) expect(styled.objects[id]).toMatchObject({ width: 108, height: 72 });
  const { library } = browserEdit(styled, { type: "saveTemplate", name: "Large", id: "a" });
  const result = browserEdit({ ...base, library }, { type: "pose", owner: "s", index: 1,
    edit: { type: "applyTemplate", id: "a", name: "Large", size } });
  expect(previewScene(result, { owner: "s", index: 0 }).objects.a).toMatchObject({ width: 108, height: 72 });
  expect(previewScene(result, { owner: "s", index: 1 }).objects.a).toMatchObject({ width: 297, height: 150, style });
});

test("Design keeps later text animation offsets on the original wording, including emoji prefixes", () => {
  const slide = browserEdit(document(), {type:"addObject", id:"t", origin:{x:60,y:90}, width:300,height:100,
    content:{kind:"text",text:"Go red fox!"}});
  const animation = structuredClone(emptyAnimation);
  entrance(animation,"s").changes.t = {style:{typography:{runs:[{start:3,end:10,fill:"#11111100"}]}}};
  const reveal = insertCel(animation,"s",0,false,"reveal");
  reveal.changes.t = {style:{typography:{runs:[{start:3,end:10,fill:"#111111"}]}},
    timing:{ease:"linear",rgb:true,textSteps:{unit:"word",offsets:[3,7,10],interval:.5}}};
  insertCel(animation,"s",1,false,"replace").changes.t = {content:{text:"Other words"}};
  const later = insertCel(animation,"s",2,false,"later");
  later.changes.t = {style:reveal.changes.t.style,timing:{ease:"linear",textSteps:{unit:"character",offsets:[0,1,2],interval:.5}}};
  const revised = browserEdit({...slide,animation}, {type:"setText",id:"t",text:"🚀 Go red fox!",
    runs:[{start:6,end:13,fill:"#111111"}]}, {s:"reveal"}, {owner:"s",index:1});
  const changed = revised.animation!.transitions;
  expect(changed.s.changes.t.style).toEqual({typography:{runs:[{start:6,end:13,fill:"#11111100"}]}});
  expect(changed.reveal.changes.t.style).toEqual({typography:{runs:[{start:6,end:13,fill:"#111111"}]}});
  expect(changed.reveal.changes.t.timing?.textSteps?.offsets).toEqual([6,10,13]);
  expect(changed.later).toEqual(later);
  expect(revised.objects.t.content).toMatchObject({text:"🚀 Go red fox!"});
  const both = browserEdit(revised, {type:"setText",id:"t",text:"See 🦊 red fox now!"});
  expect(both.animation!.transitions.s.changes.t.style).toMatchObject({typography:{runs:[{start:7,end:14}]}});
  expect(both.animation!.transitions.reveal.changes.t.timing?.textSteps?.offsets).toEqual([7,11,14]);
  expect(both.animation!.transitions.later).toEqual(later);
  const inserted = browserEdit(revised,{type:"setText",id:"t",text:"🚀 Go red sly fox!"});
  expect(inserted.animation!.transitions.reveal.changes.t.timing?.textSteps?.offsets).toEqual([6,10,14,17]);
  const removed = browserEdit(inserted,{type:"setText",id:"t",text:"🚀 Go fox!"});
  expect(removed.animation!.transitions.reveal.changes.t.timing?.textSteps).toBeUndefined();
  expect(removed.animation!.transitions.s.changes.t.style).toMatchObject({typography:{runs:[{start:6,end:9}]}});
});

test("Design includes words added to the ends of a whole-label reveal", () => {
  const slide = browserEdit(document(), {type:"addObject", id:"t", origin:{x:60,y:90}, width:300,height:100,
    content:{kind:"text",text:"red fox"}});
  const animation = structuredClone(emptyAnimation);
  insertCel(animation,"s",0,false,"reveal").changes.t = {show:true,
    timing:{ease:"linear",textSteps:{unit:"word",offsets:[0,4,7],interval:.5,backwards:true}}};
  const edited = browserEdit({...slide,animation},{type:"setText",id:"t",text:"The red fox"});
  const final = browserEdit(edited,{type:"setText",id:"t",text:"The red fox runs"});
  expect(final.animation!.transitions.reveal.changes.t.timing?.textSteps)
    .toEqual({unit:"word",offsets:[0,4,8,12,16],interval:.25,backwards:true});
});

test("Design inserts visible paragraphs without taking the clicks of existing bullets", () => {
  const slide = browserEdit(document(), {type:"addObject", id:"t", origin:{x:60,y:90}, width:300,height:100,
    content:{kind:"text",text:"Cheap\nVerify\nTrain"}});
  const animation = structuredClone(emptyAnimation);
  entrance(animation,"s").changes.t = {paragraphs:[0,0,0]};
  insertCel(animation,"s",0,false,"first").changes.t = {paragraphs:[1,0,0]};
  insertCel(animation,"s",1,false,"second").changes.t = {paragraphs:[1,1,0]};
  insertCel(animation,"s",2,false,"third").changes.t = {paragraphs:[1,1,1]};
  const other = insertCel(animation,"s",3,false,"other");
  other.changes.t = {content:{text:"Different\nwords"},paragraphs:[0,1]};
  const pose = {owner:"s", index:1};
  const updated = browserEdit({...slide,animation}, {type:"setText",id:"t",text:"Overview\nCheap\nVerify\nTrain"}, {s:"first"}, pose);
  for (let index = 0; index <= 3; index++) {
    expect(previewScene(updated,{owner:"s",index}).objects.t.paragraphs).toEqual([1,Number(index>0),Number(index>1),Number(index>2)]);
  }
  const revised = browserEdit(updated,{type:"setText",id:"t",text:"Overview\nVerify\nTrain\nExtra"}, {s:"first"}, pose);
  expect(revised.animation!.transitions.first.changes.t.paragraphs).toEqual([1,0,0,1]);
  expect(revised.animation!.transitions.second.changes.t.paragraphs).toEqual([1,1,0,1]);
  expect(revised.animation!.transitions.other).toEqual(other);
});

test("opacity spans the full marker even at cycle boundaries and spring overshoots", () => {
  const marker = { ease:"spring", offset:.2, duration:.4, temporaryOpacity:0, cycles:2, autoReverse:true };
  expect([0,.1,.2,.3,.4,.5,.599,.6,.7,1].map(t => activeOpacity(marker,t,1)))
    .toEqual([undefined,undefined,0,0,0,0,0,undefined,undefined,undefined]);
  expect(activeOpacity({...marker,ease:"cut"},.3,1)).toBeUndefined();
});

test("a delayed reversing blink ends while a longer movement continues", () => {
  const marker = { ease:"linear", offset:.2, duration:.4, blinks:1, autoReverse:true };
  const frames = Array.from({length:61}, (_, i) => i).filter(i => emphasisActive(marker,i/60,1));
  expect(frames).toEqual(Array.from({length:24}, (_, i) => i+12));
  expect(emphasisActive({...marker,offset:0},0,1)).toBe(true);
  expect(emphasisActive({...marker,ease:"cut"},.3,1)).toBe(false);
});

test("Design changes only the selected marks across earlier, intermediate and final styles", () => {
  const slide = browserEdit(document(), {type:"addObject",id:"t",origin:{x:60,y:90},width:300,height:100,
    content:{kind:"text",text:"Go now"}});
  const animation = structuredClone(emptyAnimation);
  insertCel(animation,"s",0,false,"bold").changes.t = {
    style:{typography:{runs:[{start:0,end:6,bold:true}]}},timing:{ease:"cut"},
  };
  const step = insertCel(animation,"s",1,true,"strike");
  step.changes.t = {
    style:{typography:{runs:[{start:0,end:6,bold:true,strikethrough:true}]}},
    timing:{ease:"cut"},
  };
  insertCel(animation,"s",2,false,"replace").changes.t = {
    content:{text:"Other"},style:{typography:{runs:[{start:0,end:5,bold:true}]}},
  };
  const edit = {type:"setText" as const,id:"t",text:"Go now",runs:[
    {start:0,end:2,bold:true,strikethrough:true,italic:true},{start:2,end:6,bold:true,strikethrough:true},
  ]};
  const revised = browserEdit({...slide,animation},edit,{s:"strike"},{owner:"s",index:2});
  const at = (index:number, progress=1) => previewScene(revised,{owner:"s",index},progress).objects.t.style?.typography?.runs;
  expect(at(0)).toEqual([{start:0,end:2,italic:true}]);
  expect(at(1)).toEqual([{start:0,end:2,bold:true,italic:true},{start:2,end:6,bold:true}]);
  expect(at(2)).toEqual(edit.runs);
  expect(at(3)).toEqual([{start:0,end:5,bold:true}]);
  const removed = browserEdit(revised,{...edit,runs:[]},{s:"s"},{owner:"s",index:0});
  expect(previewScene(removed,{owner:"s",index:1},1).objects.t.style?.typography?.runs)
    .toEqual([{start:0,end:6,bold:true}]);
});

test("Design applies object templates at the displayed pose and keeps relative motion", () => {
  const scene = browserEdit(document(), {type:"addObject",id:"sample",origin:{x:600,y:30},
    width:100,height:100,content:{kind:"rectangle"}});
  const plain = browserEdit(scene,{type:"saveTemplate",id:"sample",name:"Plain"});
  const sample = browserEdit(plain,{type:"setPlacement",id:"sample",field:"rotation",value:45});
  const saved = browserEdit(sample,{type:"saveTemplate",id:"sample",name:"Tilt"});
  const animation = structuredClone(emptyAnimation);
  insertCel(animation,"s",0,false,"first").changes.a = {rotation:30,timing:{ease:"linear",duration:.4}};
  insertCel(animation,"s",1,false,"second").changes.a = {rotation:90};
  const result = browserEdit({...saved,animation},{type:"applyTemplate",id:"a",name:"Tilt"},
    {s:"first"},{owner:"s",index:1});
  expect([0,1,2].map(index => previewScene(result,{owner:"s",index}).objects.a.rotation)).toEqual([15,45,105]);
  expect(result.animation!.transitions.first.changes.a.timing).toEqual({ease:"linear",duration:.4});
  const reset = browserEdit(result,{type:"applyTemplate",id:"a",name:"Plain"},
    {s:"first"},{owner:"s",index:1});
  expect([0,1,2].map(index => previewScene(reset,{owner:"s",index}).objects.a.rotation ?? 0)).toEqual([-30,0,60]);
});

test("inline measurements ease across overlapping runs and back to inherited values", () => {
  const slide = browserEdit(document(), {type:"addObject",id:"t",origin:{x:60,y:90},width:300,height:100,
    content:{kind:"text",text:"ABCD"}});
  const animation = structuredClone(emptyAnimation);
  const before = [{start:0,end:2,letterSpacing:-2,bold:true}];
  const after = [{start:1,end:3,letterSpacing:0,size:32,strokeWidth:4}];
  entrance(animation,"s").changes.t = {style:{typography:{letterSpacing:2,size:48,runs:before}}};
  insertCel(animation,"s",0,false,"adjust").changes.t = {
    style:{typography:{letterSpacing:4,runs:after}},timing:{ease:"linear",duration:1},
  };
  insertCel(animation,"s",1,false,"reset").changes.t = {
    style:{typography:{runs:[]}},timing:{ease:"linear",duration:1},
  };
  const at = (index:number, progress:number) => previewScene({...slide,animation},{owner:"s",index},progress)
    .objects.t.style?.typography?.runs;
  expect(at(1,0)).toEqual(before);
  expect(at(1,.5)).toEqual([
    {start:0,end:1,letterSpacing:1,bold:true},
    {start:1,end:2,letterSpacing:-1,bold:true,size:40,strokeWidth:2},
    {start:2,end:3,letterSpacing:1,size:40,strokeWidth:2},
  ]);
  expect(at(1,1)).toEqual(after);
  expect(at(2,.5)).toEqual([{start:1,end:3,letterSpacing:2,size:40,strokeWidth:2}]);
  expect(at(2,1)).toEqual([]);
});

test("inline springs overshoot without negative stroke widths or font sizes", () => {
  const from = { ...defaultText, typography: { ...defaultType, runs: [
    {start:0,end:2,size:64,letterSpacing:6,strokeWidth:4},
  ] } };
  const to = { ...defaultText, typography: { ...defaultType, size:1, letterSpacing:0 } };
  expect(interpolateRunMetrics(from,to,1.25)).toEqual([{start:0,end:2,size:1,letterSpacing:-1.5,strokeWidth:0}]);
});

test("visibility follows the final pass of a repeating letter fade", () => {
  for (const show of [true, false]) {
    const animation = structuredClone(emptyAnimation);
    const scene = { ...document(), animation };
    scene.objects.a.content = { kind:"text", text:"ABCD" };
    entrance(animation, "s").changes.a = { show:!show };
    const timing = { ease:"linear", duration:2.5, cycles:2.5, autoReverse:false,
      textSteps:{unit:"character" as const, offsets:[0,1,2,3,4], interval:.2} };
    insertCel(animation, "s", 0).changes.a = { show, timing };
    insertCel(animation, "s", 1).changes.a = { x:240 };
    for (const [index, progress] of [[1,1], [2,.5], [2,1]]) {
      const item = previewScene(scene, {owner:"s",index}, progress).objects.a;
      expect(hiddenObjects(animation, "s", index).has("a")).toBe(false);
      expect(item.reveal).toMatchObject({progress:.5, exiting:!show});
      const {textSteps, progress:p} = item.reveal!;
      expect(textSteps!.offsets.slice(0,-1).map(i => Math.round(100*stepProgress(textSteps!,i,p))))
        .toEqual([100,75,25,0]);
    }
    timing.cycles = 1;
    timing.autoReverse = true;
    expect(hiddenObjects(animation, "s", 2).has("a")).toBe(show);
    expect(previewScene(scene, {owner:"s",index:2}).objects.a.show === false).toBe(show);
  }
});

test("partial fades inherit authored opacity and hold it through the next move", () => {
  for (const show of [true, false]) {
    const animation = structuredClone(emptyAnimation);
    const deck = { ...document(), animation };
    Object.assign(deck.objects.a, { show: !show, opacity: .8 });
    insertCel(animation, "s", 0).changes.a = {
      show, appear: "fade", disappear: "fade", timing: { ease: "linear", duration: 1, cycles: 1.25 },
    };
    insertCel(animation, "s", 1).changes.a = { x: 240 };
    for (const [index, progress] of [[1,.2], [1,1], [2,0], [2,.5], [2,1]]) {
      const item = previewScene(deck, { owner: "s", index }, progress).objects.a;
      expect(item.show).toBe(true);
      expect(item.opacity).toBeCloseTo(show ? .2 : .6);
    }
  }
});

test("a sampled reveal follows the next move without becoming an authored property", () => {
  for (const effect of ["wipeRight", "blindsVertical", "wheel4", "diamondIn", "zoomFade"]) {
    const animation = structuredClone(emptyAnimation);
    const deck = { ...document(), animation };
    deck.objects.a.show = false;
    insertCel(animation, "s", 0).changes.a = { show: true, appear: effect,
      timing: { ease: "linear", duration: 1, cycles: 1.75, autoReverse: true } };
    insertCel(animation, "s", 1).changes.a = { x: 240, timing: { ease: "linear", duration: 1 } };
    insertCel(animation, "s", 2).changes.a = { show: false };
    for (const [index, progress, x] of [[1,1,20], [2,.5,130], [2,1,240]]) {
      const item = previewScene(deck, {owner:"s", index}, progress).objects.a;
      expect(item).toMatchObject({ x, show:true, reveal:{effect, progress:.5, exiting:false} });
      expect(properties(item)).not.toHaveProperty("reveal");
    }
    expect(previewScene(deck, {owner:"s", index:3}).objects.a.reveal).toBeUndefined();
  }
});

test("splitting a curved path preserves its clock, delay and trajectory", () => {
  for (const ease of ["linear", "smooth", "ease"]) for (const cut of [.37, .6, .81]) {
    for (const autoReverse of [false,true]) for (const cycles of [.75,1,2,2.5,2.75]) {
      const animation = structuredClone(emptyAnimation);
      const end = insertCel(animation, "s", 0);
      end.changes.a = { x: 600, y: 410, motion: {x: -80, y: 290}, timing: {ease, offset: .2, duration: .8, autoReverse, cycles} };
      const initial = { ...document(), animation };
      const original = structuredClone(initial);
      const cursor = { owner:"s", index:1 };
      splitCel(animation, "s", 1, cut, initial, previewScene(initial, cursor, cut));
      for (const frame of animation.sequences.s) {
        const path = animation.transitions[frame.id].changes.a.motion!;
        if (!("nodes" in path)) throw new Error("Expected a split cubic");
        expect(path.nodes[0].at).toBe(0);
        expect(path.nodes[path.nodes.length-1].at).toBe(1);
        for (const [i,node] of path.nodes.entries()) {
          if (node.move) expect(node.at).toBe(path.nodes[i-1].at);
          else if (i) expect(node.at).toBeGreaterThan(path.nodes[i-1].at);
        }
      }
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        const expected = previewScene(original, cursor, t).objects.a;
        const actual = t < cut ? previewScene(initial, cursor, t / cut).objects.a
          : previewScene(initial, {owner:"s",index:2}, (t-cut)/(1-cut)).objects.a;
        expect(Math.hypot(actual.x-expected.x, actual.y-expected.y)).toBeLessThan(.5);
      }
    }
  }
});

test("a split keeps the path and signed spin on their own clocks before, during and after their overlap", () => {
  for (const cut of [.1, .3, .5, .8, .9]) for (const longer of ["spin", "path"]) {
    const animation = structuredClone(emptyAnimation);
    const end = insertCel(animation, "s", 0);
    const short = { ease:"linear", offset:.3, duration:.5 };
    const long = { ease:"linear", duration:1 };
    end.changes.a = { x:600, y:410, motion:{x:-80,y:290}, rotation:-485,
      timing:longer === "spin" ? short : long,
      rotationTiming:{ ...(longer === "path" ? short : long), spin:true } };
    const initial = { ...document(), animation };
    initial.objects.a.rotation = 55;
    const original = structuredClone(initial);
    const cursor = { owner:"s", index:1 };
    splitCel(animation, "s", 1, cut, initial, previewScene(initial, cursor, cut));
    const [first, second] = animation.sequences.s.map(f => animation.transitions[f.id]);
    expect(playbackDuration(first)).toBeCloseTo(cut);
    expect(playbackDuration(second)).toBeCloseTo(1-cut);
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const reference = previewScene(original, cursor, t).objects.a;
      const point = previewScene(initial, {owner:"s",index:t <= cut ? 1 : 2},
        t <= cut ? t/cut : (t-cut)/(1-cut)).objects.a;
      expect(point.rotation).toBeCloseTo(reference.rotation!, 6);
      expect(point.x).toBeCloseTo(reference.x, 6);
      expect(point.y).toBeCloseTo(reference.y, 6);
    }
  }
});

test("splitting a paragraph fade keeps both incoming and outgoing lines on their smooth curve", () => {
  for (const stagger of [false, true]) {
    const animation = structuredClone(emptyAnimation);
    const end = insertCel(animation, "s", 0);
    const timing = { ease:"smooth", ramp:[.4,.6] as [number,number], duration:1,
      ...(stagger && { textSteps:{unit:"word" as const, offsets:[0,4,8,12,18], interval:.2} }) };
    const from = [0,1,1], to = [1,0,1];
    entrance(animation, "s").changes.a = { paragraphs:from };
    end.changes.a = { paragraphs:to, timing };
    const scene = { ...document(), animation };
    scene.objects.a.content = { kind:"text", text:"one two\nred orange\nblue" };
    scene.objects.a.style = defaultText;
    const cut = .32;
    splitCel(animation, "s", 1, cut, previewScene(scene, {owner:"s",index:0}),
      previewScene(scene, {owner:"s",index:1}, cut));
    for (let i = 1; i < 60; i++) {
      const t = i / 60;
      const item = previewScene(scene, {owner:"s",index:t <= cut ? 1 : 2},
        t <= cut ? t/cut : (t-cut)/(1-cut)).objects.a;
      const p = eased(timing,t);
      expect(item.paragraphs).toEqual([expect.closeTo(p,7),expect.closeTo(1-p,7),1]);
      if (stagger) {
        expect(item.reveal?.rows).toEqual([from,to]);
        expect(item.reveal?.progress).toBeCloseTo(p,7);
      } else expect(item.reveal).toBeUndefined();
    }
  }
});

test("splitting a partial text fade preserves each letter's opacity and keeps editable colors", () => {
  const animation = structuredClone(emptyAnimation);
  const end = insertCel(animation, "s", 0);
  const scene = { ...document(), animation };
  scene.objects.a.content = { kind:"text", text:"ABCD" };
  scene.objects.a.style = { ...defaultText, typography:{ ...defaultType, runs:[{start:1,end:3,fill:"#11223300"}] } };
  end.changes.a = {
    appear:"fade", style:{typography:{runs:[{start:1,end:3,fill:"#112233"}]}},
    timing:{ease:"linear",duration:.6,rgb:true,textSteps:{unit:"character",offsets:[1,2,3],interval:1/3}},
  };
  for (const [index,cut] of [[1,1/3],[2,.5]]) {
    splitCel(animation,"s",index,cut,previewScene(scene,{owner:"s",index:index-1}),
      previewScene(scene,{owner:"s",index},cut));
  }
  for (let i=1; i<=3; i++) {
    const change = animation.transitions[animation.sequences.s[i-1].id].changes.a;
    expect(change.timing?.textSteps?.fadeRange).toEqual([expect.closeTo((i-1)/3), expect.closeTo(i/3)]);
    const item = previewScene(scene,{owner:"s",index:i},.5).objects.a;
    const runs = item.style!.typography!.runs!;
    for (const j of [1,2]) {
      const fill = runs.find(r => r.start <= j && r.end > j)!.fill!;
      expect(fill).toMatch(/^#112233([A-F0-9]{2})?$/);
      const visible = Math.max(0, Math.min(1, (i-j+.5)/2));
      expect(Math.abs(parseInt(fill.slice(7) || "ff",16)-visible*255)).toBeLessThan(1);
    }
  }
});

test("a word fade keeps its clock across an inserted pose until visibility is edited", () => {
  for (const show of [true, false]) {
    const animation = structuredClone(emptyAnimation);
    const end = insertCel(animation, "s", 0);
    const timing = { ease:"smooth", ramp:[.4,.6] as [number,number], duration:1,
      textSteps:{ unit:"word" as const, offsets:[0,4,8,13], interval:.25 } };
    entrance(animation, "s").changes.a = { show:!show };
    end.changes.a = { show, timing };
    const scene = { ...document(), animation };
    scene.objects.a.content = { kind:"text", text:"one two three" };
    scene.objects.a.style = defaultText;
    const cut = .32;
    splitCel(animation, "s", 1, cut, previewScene(scene, {owner:"s",index:0}),
      previewScene(scene, {owner:"s",index:1}, cut));
    expect(hiddenObjects(animation, "s", 1).has("a")).toBe(false);
    expect(hiddenObjects(animation, "s", 2).has("a")).toBe(!show);
    for (let i = 1; i < 60; i++) {
      const t = i / 60;
      const item = previewScene(scene, {owner:"s",index:t <= cut ? 1 : 2},
        t <= cut ? t/cut : (t-cut)/(1-cut)).objects.a;
      expect(item.reveal?.progress).toBeCloseTo(show ? eased(timing,t) : 1-eased(timing,t), 6);
      expect(item.reveal?.textSteps?.offsets).toEqual(timing.textSteps.offsets);
    }
    showAt(animation, "s", 1, ["a"], false);
    expect(hiddenObjects(animation, "s", 1).has("a")).toBe(true);
    showThroughout(animation, "s", ["a"], true);
    for (const step of Object.values(animation.transitions)) {
      expect(step.changes.a.timing?.textSteps?.fadeRange).toBeUndefined();
    }
  }
});

test("inserting a pose during a group turn preserves the shared arc and speed", () => {
  for (const cut of [.15, .72]) {
    const animation = structuredClone(emptyAnimation);
    const end = insertCel(animation, "s", 0);
    const scene = { ...document(), animation };
    scene.objects.a.groups = ["g"];
    scene.objects.b = { ...scene.objects.a, x:420 };
    scene.objectOrder.push("b");
    for (const [id, x] of [["a",420],["b",20]] as const) {
      end.changes[id] = { x, y:10, rotation:-540, timing:{ spin:true, ease:"smooth", duration:1 } };
    }
    const original = structuredClone(scene), cursor = { owner:"s", index:1 };
    splitCel(animation, "s", 1, cut, scene, previewScene(scene, cursor, cut));
    for (let i=0; i<=60; i++) {
      const t = i/60;
      const reference = previewScene(original, cursor, t).objects;
      const sample = previewScene(scene, {owner:"s",index:t<=cut ? 1 : 2},
        t<=cut ? t/cut : (t-cut)/(1-cut)).objects;
      for (const id of ["a","b"]) {
        expect(sample[id].rotation ?? 0).toBeCloseTo(reference[id].rotation ?? 0, 6);
        expect(sample[id].x).toBeCloseTo(reference[id].x, 6);
        expect(sample[id].y).toBeCloseTo(reference[id].y, 6);
      }
    }
  }
});

test("repeated splits inside both smooth ramps preserve the original opacity and signed angle", () => {
  for (const field of ["rotation", "opacity"] as const) {
    const animation = structuredClone(emptyAnimation);
    const end = insertCel(animation, "s", 0);
    end.changes.a = {
      [field]: field === "rotation" ? -540 : .12,
      timing:{ease:"smooth", ramp:[.3,.4], duration:1, ...(field === "rotation" && {spin:true})},
    };
    const scene = { ...document(), animation };
    scene.objects.a.rotation = 15;
    scene.objects.a.opacity = .8;
    const original = structuredClone(scene);
    const times = [0, .1, .16, .71, .96, 1];
    for (let index = 1; index < times.length - 1; index++) {
      const prior = times[index - 1];
      const cut = (times[index] - prior) / (1 - prior);
      const cursor = { owner:"s", index };
      splitCel(animation, "s", index, cut, previewScene(scene, {...cursor,index:index-1}), previewScene(scene, cursor, cut));
    }
    for (const [i, frame] of animation.sequences.s.entries()) {
      const step = animation.transitions[frame.id];
      const [from, to] = step.changes.a.timing!.rampRange!;
      expect(from).toBeCloseTo(times[i], 10);
      expect(to).toBeCloseTo(times[i+1], 10);
      for (let n = 0; n <= 60; n++) {
        const t = times[i] + (times[i+1] - times[i]) * n/60;
        const expected = previewScene(original, {owner:"s",index:1}, t).objects.a;
        const live = previewScene(scene, {owner:"s",index:i+1}, n/60).objects.a;
        expect(live[field]).toBeCloseTo(expected[field]!, 8);
      }
    }
  }
});

test("splitting a delayed fade keeps one visibility switch and the original resting opacity", () => {
  for (const show of [true, false]) {
    const animation = structuredClone(emptyAnimation);
    const end = insertCel(animation, "s", 0);
    end.changes.a = { show, [show ? "appear" : "disappear"]:"fade", timing:{ease:"linear", offset:.2, duration:.8} };
    const scene = { ...document(), animation };
    scene.objects.a.opacity = .6;
    scene.objects.a.show = !show;
    splitCel(animation, "s", 1, .4, scene, previewScene(scene, {owner:"s",index:1}, .4));
    const first = animation.transitions[animation.sequences.s[0].id];
    expect(playbackDuration(first)).toBeCloseTo(.4);
    expect(playbackDuration(end)).toBeCloseTo(.6);
    expect(first.changes.a.opacity).toBeCloseTo(show ? .15 : .45);
    expect(end.changes.a.opacity).toBeCloseTo(.6);
    expect(first.changes.a.show).toBe(show ? true : undefined);
    expect(end.changes.a.show).toBe(show ? undefined : false);
    expect(end.changes.a.timing?.offset).toBeUndefined();
  }
});
