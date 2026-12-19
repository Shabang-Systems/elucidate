import { PresenterClock } from "../src/player/clock";
import { frameImages, prepareImages, preparePlayback } from "../src/player/frames/pictures";
import { timeline } from "../src/player/frames/take";
import { imageSources } from "../src/api/media/assets";
import { expect, test } from "bun:test";
import { clipKey, filmCues, frameIndex, nextFrame, samples, type Film } from "../src/player/frames/film";
import { beginning, buildsLeft, previewHistory, recordedDeck, samePose, successors } from "../src/player/sequence";
import type { Scene } from "../src/api/scene";

const deck = { order: ["a", "b", "c"], slides: { a: {}, b: {}, c: {} }, objects: {}, animation: {
  sequences: { b: [{ id: "frame", delay: 2, automatic: true }] },
  transitions: { frame: { changes: { x: { x: 12, timing: { ease: "linear", duration: 1.2 } } }, morphs: [] } },
  start: "b", ends: ["a"], slideLinks: { z: { from: "b", to: "c" }, y: { from: "b", to: "a" }, x: { from: "a", to: "b" } }
} } as unknown as Scene;

test("thumbnail navigation compares settled poses independently of the incoming transition", () => {
  const start = beginning(deck);
  const [build] = successors(deck, start);
  const [linked, other] = successors(deck, build);
  const jump = { ...start, owner: linked.owner };
  expect(clipKey(linked)).not.toBe(clipKey(jump));
  expect(samePose(linked, jump)).toBe(true);
  expect(samePose(other, jump)).toBe(false);
  expect(samePose(start, build)).toBe(false);
});

test("HTML records every jump target, build and branch without following cycles", () => {
  expect(Array.from(filmCues(deck), clipKey)).toEqual(["a/0", "b/0", "b/1", "link/y", "link/z", "c/0"]);
  const loop = structuredClone(deck);
  loop.animation!.ends = ["c"];
  const keys = Array.from(filmCues(loop), clipKey);
  expect(keys).toEqual(["a/0", "link/x", "b/0", "b/1", "link/y", "link/z", "c/0"]);
  delete loop.animation;
  expect(Array.from(filmCues(loop), clipKey)).toEqual(["a/0", "b/0", "c/0"]);
});

test("offline routes retain group clocks, branches and notes without the editable source", () => {
  const scene = structuredClone(deck);
  scene.slides.b.notes = "Keep these notes";
  scene.objects.label = { parent: "b", groups: ["g"], x: 0, y: 0, width: 10, height: 10,
    content: { kind: "text", text: "source copy" }, pdf: "assets/original.pdf" };
  const data = scene.animation!;
  data.sequences.g = [{ ...data.sequences.b[0], id: "group", name: "private name" }];
  data.transitions.group = { ...data.transitions.frame, changes: { label: { timing: { ease: "linear", duration: 3 } } } };
  data.endDelays = { a: 4 };
  const json = JSON.stringify(recordedDeck(scene));
  const saved = JSON.parse(json);
  expect(json).not.toContain("source copy");
  expect(json).not.toContain("original.pdf");
  expect(json).not.toContain("private name");
  expect(saved.slides.b.notes).toBe("Keep these notes");
  expect(saved.animation.endDelays.a).toBe(4);
  expect(buildsLeft(saved, beginning(saved))).toBe(1);
  expect(successors(saved, beginning(saved))[0].duration).toBe(3);
  expect(Array.from(filmCues(saved))).toEqual(Array.from(filmCues(scene)));
  expect(previewHistory(saved, "c")).toEqual(previewHistory(scene, "c"));
  expect(scene.objects.label.pdf).toBe("assets/original.pdf");
});

test("recorded playback samples exact endpoints, holds delayed cuts and seeks by elapsed time", () => {
  const cue = beginning(deck);
  expect([...samples(cue)]).toEqual([1]);
  expect([...samples({...cue, delay: 4})]).toEqual([0, 1]);
  expect(frameIndex(2, .99)).toBe(0);
  expect(frameIndex(2, 1)).toBe(1);
  const frames = [...samples(successors(deck, cue)[0])];
  expect(frames).toHaveLength(73);
  expect(frames[frameIndex(frames.length, .5)]).toBe(.5);
  expect(frames[frameIndex(frames.length, .999)]).toBeLessThan(1);
  expect(frames[frameIndex(frames.length, 1)]).toBe(1);
  for (const [i, t] of frames.entries()) expect(frameIndex(frames.length, t)).toBe(i);
});

test("flags, keyframe timing and deterministic branches", () => {
  const first = beginning(deck);
  expect(first.owner).toBe("b");
  const [frame] = successors(deck, first);
  expect(frame).toMatchObject({ index: 1, delay: 2, duration: 1.2, automatic: true });
  expect(buildsLeft(deck, first)).toBe(1);
  expect(buildsLeft(deck, frame)).toBe(0);
  const choices = successors(deck, frame);
  expect(buildsLeft(deck, choices[0])).toBe(0);
  expect(choices.map(c => c.owner)).toEqual(["a", "c"]);
  expect(successors(deck, choices[0])).toEqual([]);
  expect(successors(deck, choices[1])).toEqual([]);
});
test("opening Preview on the final slide can step back through the incoming builds", () => {
  expect(previewHistory(deck, "c").map(c => [c.owner,c.index])).toEqual([["b",0],["b",1],["c",0]]);
  expect(previewHistory({...deck, animation:undefined}, "c").map(c => c.owner)).toEqual(["a","b","c"]);
  expect(previewHistory(deck)).toEqual([beginning(deck)]);
  const isolated = { ...deck, animation:{ ...deck.animation!, ends:["b"] } };
  expect(previewHistory(isolated,"c").map(c => c.owner)).toEqual(["c"]);
});

test("unwired decks play in outline order", () => {
  const plain = { ...deck, animation: undefined };
  expect(successors(plain, beginning(plain))[0].owner).toBe("b");
  expect(successors(plain, {owner:"c",index:0})).toEqual([]);
});

import { defaultText } from "../src/api/style";
import { fadePose } from "../src/api/cels/fade";
import { intervalMotion } from "../src/api/cels/interval-motion";
import { playbackPose } from "../src/player/pose";
import { emptyAnimation, entrance } from "../src/api/animation";
import { emptyScene } from "../src/api/scene";

test("nested tracks use the parent clock, carry translation and inherit visibility", () => {
  const animation = structuredClone(emptyAnimation);
  animation.sequences.a = [{id:"a1", name:"", automatic:false, delay:0}];
  animation.sequences.g = [{id:"g1", name:"", automatic:false, delay:0}];
  entrance(animation, "a1").changes.x = { x: 110, timing: { ease: "linear", duration: 2 } };
  entrance(animation, "g1").changes.x = { x: 30, timing: { ease: "linear", duration: 1 } };
  const box = {x:0, y:0, width:100, height:100};
  const scene: Scene = { ...emptyScene, animation, slides:{a:{...box,name:null,children:["f","x"]}},order:["a"],
    objectOrder:["f","x"], objects:{
      f:{...box,parent:"a",opacity:0.5,content:{kind:"rectangle"}},
      x:{...box,x:10,parent:"a",groups:["g"],frame:"f",content:{kind:"circle"}}
    } };
  const at = playbackPose(scene,{owner:"a",index:1},"a");
  expect(at(0.5)[2]).toMatchObject({x:80, opacity:0.5});
  expect(at(1)[2]).toMatchObject({x:130, opacity:0.5});
  expect(scene.objects.x.x).toBe(10);
});

test("disconnected frames hold their children until a sibling finishes moving", () => {
  const animation = structuredClone(emptyAnimation);
  animation.sequences.a = [{id:"k", name:"", automatic:false, delay:0}];
  const step = entrance(animation, "k");
  step.changes.f = { x:80, show:false, unlinked:true, disappear:"fade" };
  step.changes.y = { x:100, timing:{ ease:"linear", duration:1 } };
  const box = {x:0, y:0, width:100, height:100};
  const scene: Scene = { ...emptyScene, animation, slides:{a:{...box,name:null,children:["f","x","y"]}}, order:["a"],
    objectOrder:["f","x","y"], objects:{
      f:{...box,parent:"a",content:{kind:"frame",layout:defaultLayout}},
      x:{...box,x:10,parent:"a",frame:"f",content:{kind:"circle"}},
      y:{...box,parent:"a",content:{kind:"rectangle"}},
    } };
  const cue = {owner:"a",index:1};
  const at = playbackPose(scene,cue,"a");
  for (const t of [1/60,.5,59/60]) {
    const [,frame,child,sibling] = at(t);
    expect(frame.x).toBe(0);
    expect(child.x).toBe(10);
    expect(child.show).not.toBe(false);
    expect(sibling.x).toBeCloseTo(100*t);
  }
  expect(at(1)[2]).toMatchObject({x:90,show:false});
  expect(intervalMotion(scene,cue,at(1)).changes.x.unlinked).toBe(true);
  step.changes.x = { x:60, timing:{ease:"linear", duration:1} };
  const moving = intervalMotion(scene,cue,at(1));
  expect(moving.frameVisibility.get("x")).toBe("f");
  expect(moving.timings.get("x")).toEqual(step.changes.x.timing);
  expect(playbackPose(scene,cue,"a")(.5)[2].x).toBe(35);
});

import { slideTransition } from "../src/components/cels/slide-transition";

test("a whole-slide fade composites once and a linked object still moves independently", () => {
  const route = { from: "a", to: "b", automatic: false, delay: 0 };
  const step = entrance(structuredClone(emptyAnimation), "link");
  step.ease = "linear";
  step.changes.b = { timing: { ease: "linear", duration: 0.6 } };
  const page = { kind: "slide" as const, id: "b", x: 0, y: 0, width: 400, height: 300 };
  const from = [page, { ...page, kind: "object" as const, id: "x" }];
  const to = [page, { ...page, kind: "object" as const, id: "y" }];
  expect(slideTransition(route, step, from, to, .5).motion.dissolve).toBe(.5);
  const push = { ...route, effect: { kind: "push" as const, dir: "l" } };
  const { motion } = slideTransition(push, step, from, to, .25);
  expect(motion.page).toEqual({ kind: "push", dir: "l", t: .25 });
  expect(motion.dissolve).toBeUndefined();
  const black = { ...route, throughBlack: true };
  const translucent = [{ ...page, opacity: .25 }, to[1]];
  expect(slideTransition(route, step, from, translucent, .5).motion.dissolve).toBe(.5);
  expect(slideTransition(black, step, from, translucent, .5).motion).toMatchObject({ blackout: 1, dissolve: 1 });
  const cut = { ...black, effect: { kind: "cut" as const } };
  expect([0,.49,.5,.99,1].map(t => {
    const { blackout, dissolve } = slideTransition(cut, step, from, to, t).motion;
    return [blackout,dissolve];
  })).toEqual([[0,0],[0,0],[1,0],[1,0],[0,1]]);
  const random = { ...route, effect: { kind: "random" as const } };
  const kinds = [.5,.2,.9,.5].map(t => slideTransition(random, step, from, to, t).motion.page?.kind);
  expect(kinds[0]).toBeDefined();
  expect(new Set(kinds).size).toBe(1);
  for (const variant of [{kind:"wheel",spokes:6},{kind:"split",dir:"in",orient:"vert"},{kind:"push",dir:"d"}] as const) {
    const {kind,...settings} = variant;
    const effect = {...random.effect,variant:kind,...settings};
    expect(slideTransition({...route,effect},step,from,to,.5).motion.page).toMatchObject(variant);
  }
  const immediate = {...random,effect:{...random.effect,variant:"cut" as const}};
  expect(slideTransition(immediate,step,from,to,.5).motion.dissolve).toBe(0);
  for (const t of [0, .2, .45, .5, .55, .8, 1]) {
    const { motion } = slideTransition(black, step, from, to, t);
    expect(motion.dissolve).toBe(t < .5 ? 0 : 1);
    if (t === 0 || t === 1) expect(motion.blackout).toBeCloseTo(0);
    else if (t === .5) expect(motion.blackout).toBe(1);
    else if (t > .4 && t < .6) expect(motion.blackout).toBeCloseTo(.976, 3);
    else expect(motion.blackout).toBeCloseTo(.345, 3);
  }
  step.morphs.push({ from: "x", to: "y", mode: "move", matching: "content", unit: "textbox" });
  expect(slideTransition(route, step, from, to, .5).motion.dissolve).toBeUndefined();
  step.changes.y = { timing: { ease:"linear", duration:3 } };
  const pushed = slideTransition(push, step, from, to, .5).motion;
  expect(pushed.page).toEqual({kind:"push",dir:"l",t:.5});
  expect(pushed.duration).toBe(.6);
  expect(pushed.morphs).toHaveLength(0);
  expect(slideTransition(route, step, from, to, .5).motion.morphs).toHaveLength(1);
});

test("Staged Morph crosses layers in proportion to their stacking distances", () => {
  const route = { from: "a", to: "b", automatic: false, delay: 0, stagedFade: true };
  const step = entrance(structuredClone(emptyAnimation), "link");
  step.ease = "linear";
  step.duration = 1;
  const page = { kind: "slide" as const, id: "b", x: 0, y: 0, width: 400, height: 300 };
  const from = [page, ...["strip", "face"].map(id => ({ ...page, kind: "object" as const, id }))];
  const to = [page, ...["face2", "strip2"].map(id => ({ ...page, kind: "object" as const, id }))];
  for (const id of ["face", "strip"]) {
    step.morphs.push({from:id, to:id+"2", mode:"move", matching:"content", unit:"textbox"});
  }
  for (const extra of [0, 2]) {
    const layers = Array.from({ length: extra }, (_, i) => ({ ...page, kind: "object" as const, id: "layer" + i }));
    const stacked = [page, to[1], ...layers, to[2]];
    const reverse = { ...step, morphs: step.morphs.map(pair => ({ ...pair, from: pair.to, to: pair.from })) };
    for (const t of [0, .2, .3, .6, .8, 1]) {
      const forward = slideTransition(route, step, from, stacked, t).sample;
      expect(forward.findIndex(o => o.id === "strip2") < forward.findIndex(o => o.id === "face2"))
        .toBe(t < 1 / (2 + extra));
      const backward = slideTransition(route, reverse, stacked, from, t).sample;
      expect(backward.findIndex(o => o.id === "strip") < backward.findIndex(o => o.id === "face"))
        .toBe(t > 1 - 1 / (2 + extra));
    }
  }
});

test("unpaired Morph shapes fade in the outer thirds of eased travel", () => {
  const route = { from:"a", to:"b", stagedFade:true, automatic:false, delay:0 };
  const step = entrance(structuredClone(emptyAnimation), "link");
  step.duration = 1;
  step.ease = "linear";
  step.changes.b = { timing: {ease:"linear", duration:1} };
  const page = {kind:"slide" as const, id:"b", x:0, y:0, width:400, height:300};
  const from = [page, {...page, kind:"object" as const, id:"old", opacity:.6}];
  const to = [page, {...page, kind:"object" as const, id:"new", opacity:.8}];
  for (const [t, oldAlpha, newAlpha] of [[1/6,.3,0],[.6,0,0],[5/6,0,.4],[1,0,.8]]) {
    const {sample} = slideTransition(route, step, from, to, t);
    expect(sample[1].opacity).toBeCloseTo(oldAlpha);
    expect(sample[2].opacity).toBeCloseTo(newAlpha);
  }
});

import { cueProgress } from "../src/player/sequence";

test("automatic transitions keep their clock across late frames, delays and cuts", () => {
  const cue = { ...beginning(deck), duration: .7, delay: .3 };
  expect(cueProgress(cue, 1000, 250)).toBe(0);
  expect(cueProgress(cue, 1000, 650)).toBe(.5);
  expect(cueProgress(cue, 1000, 1017)).toBe(1);
  expect(cueProgress(cue, 2000, 1317)).toBeCloseTo(17 / 700);
  expect(cueProgress({ ...cue, duration: 0 }, 2300, 2299)).toBe(0);
  expect(cueProgress({ ...cue, duration: 0 }, 2300, 2300)).toBe(1);
});

test("automatic clips share one boundary at each 60 Hz refresh even with a fractional start", () => {
  const start = 1000 + 1000 / 60;
  let deadline = start;
  const clips: Film["clips"] = {};
  const take = Array.from({ length: 5 }, (_, index) => {
    const cue = { ...beginning(deck), automatic: true, duration: .7, index };
    const frames = Array.from(samples(cue), (_, i) => index * 42 + i);
    clips[clipKey(cue)] = frames;
    const at = deadline;
    deadline += 700;
    let shown = 0;
    for (let i = 1; i <= 42; i++) {
      const time = 1000 + (1 + index * 42 + i) * 1000 / 60;
      shown = nextFrame(frames, shown, cueProgress(cue, deadline, time));
      expect(shown).toBe(i);
    }
    return { at, deadline, cue, black: false };
  });
  const video = Array.from(timeline(clips, take, deadline + 1000 / 60), sample => sample.frame);
  expect(video).toEqual(Array.from({ length: 211 }, (_, i) => i));
});

import { editableBuilds, editableSlide, presentationLayers } from "../src/player/editable-slide";
import { nativeBuilds } from "../src/player/powerpoint-builds";

test("editable slide export keeps exiting objects and offsets layers from the canvas", () => {
  const slide = { id: "s", kind: "slide" as const, x: 2400, y: 120, width: 1920, height: 1080 };
  const circle = { id: "c", kind: "object" as const, x: 2460, y: 170, width: 100, height: 100,
    content: {kind:"circle" as const}, show: false };
  const data = structuredClone(emptyAnimation);
  data.sequences.s = [{id:"k", name:"", automatic:false, delay:0}];
  const step = entrance(data, "k");
  step.changes.c = { show: false };
  const builds = nativeBuilds(data, "s");
  const page = editableSlide([slide, circle], slide, builds);
  expect(page?.patch.insertions?.[0].item).toMatchObject({ x:60, y:50 });
  expect(editableSlide([slide, circle], slide)?.patch.insertions).toHaveLength(0);
  expect(editableSlide([slide], slide, builds)).toBeUndefined();
  step.changes.c.x = 16;
  expect(nativeBuilds(data, "s")).toBeUndefined();
});

test("PowerPoint exports independently animated children at slide level and keeps group targets intact", () => {
  const slide = {id:"s",kind:"slide" as const,x:0,y:0,width:1920,height:1080};
  const objects = ["a","b"].map(id => ({ ...slide, id, kind:"object" as const, groups:["outer","pair"],content:{kind:"circle" as const} }));
  for (const group of [undefined,"pair","outer"]) {
    const effects = objects.map(({id}) => ({target:id,group,period:500,temporaryOpacity:.5}));
    const page = editableSlide([slide,...objects],slide,[{automatic:false, delay:0, effects}]);
    expect(page?.patch.insertions?.map(i => i.item.groups)).toEqual(objects.map(() =>
      group === "outer" ? ["outer","pair"] : group === "pair" ? ["pair"] : []));
  }
  expect(objects[0].groups).toEqual(["outer","pair"]);
});

import { labeledShapes } from "../src/player/powerpoint-labels";

test("shared transparency keeps an inset caption editable without merging independently targeted artwork", () => {
  const box = {x:20,y:30,width:200,height:100,parent:"s"};
  const shape = {key:"a",item:{...box,content:{kind:"rectangle" as const}}};
  const label = {key:"b",item:{...box,x:40,y:40,width:160,height:80,content:{kind:"text" as const,text:"Caption"}}};
  const pair = [shape,label];
  const transparency = {automatic:false,delay:0,effects:pair.map(({key}) =>
    ({target:key,group:"g",period:1000,temporaryOpacity:.5}))};
  const paint = {automatic:false,delay:0,effects:[{target:"b",period:1000,paint:{attribute:"style.color",color:"#B9314F"}}]};
  const merged = labeledShapes(pair,[paint,transparency]);
  expect(merged).toHaveLength(1);
  expect(merged[0].caption).toEqual({key:"b",group:"g",item:label.item});
  expect(shape).not.toHaveProperty("caption");
  const move = {automatic:false,delay:0,effects:[{target:"b",period:500,path:"M 0 0 L .1 .2 E"}]};
  expect(labeledShapes(pair,[move,transparency])).toEqual(pair);
  expect(labeledShapes([shape,{...label,name:"!!caption"}],[transparency])).toHaveLength(2);
  expect(labeledShapes([shape,{...label,item:{...label.item,x:100}}],[transparency])).toHaveLength(2);
  expect(labeledShapes([shape,{...shape,key:"c"},label],[transparency])).toHaveLength(3);
});

test("offline playback includes images introduced by sparse and repeated keyframe changes", () => {
  const animation = structuredClone(emptyAnimation);
  const objects: Scene["objects"] = {
    picture: { parent: null, x: 0, y: 0, width: 90, height: 60, content: { kind: "image", src: "assets/first.png" } },
    label: { parent: null, x: 0, y: 0, width: 90, height: 60, content: { kind: "text", text: "Before" } },
  };
  expect([...imageSources({ objects })]).toEqual(["assets/first.png"]);
  entrance(animation, "one").changes = {
    picture: { content: { src: "assets/second.png" } },
    label: { content: { text: "After" } },
  };
  entrance(animation, "two").changes.picture = { content: { crop: [.25, 0, 0, 0] } };
  entrance(animation, "three").changes.picture = { content: { src: "assets/first.png" } };
  expect([...imageSources({ objects, animation })]).toEqual(["assets/first.png", "assets/second.png"]);
});

test("slide Morph moves matching images once while respecting explicit pairs and exclusions", () => {
  const route = { from:"a", to:"b", automatic:false, delay:0, effect:{kind:"morph" as const} };
  const step = entrance(structuredClone(emptyAnimation), "link");
  const page = { kind:"slide" as const, id:"b", x:0, y:0, width:400, height:300 };
  const photo = (id:string) => ({...page, id, kind:"object" as const, content:{kind:"image" as const, src:"assets/shared.png"}});
  const from = [page,photo("x"),photo("y"),photo("z")];
  const to = [page,photo("r"),photo("s"),photo("t")];
  step.changes.b = { timing:{ ease:"linear", duration:1.4 } };
  step.changes.t = { unlinked:true };
  step.morphs.push({from:"x",to:"s",mode:"crossfade",matching:"position",unit:"textbox"});
  const { motion } = slideTransition(route,step,from,to,.5);
  expect(motion.morphs.map(m=>[m.from,m.to,m.mode])).toEqual([["x","s","crossfade"],["y","r","move"]]);
  expect(motion.timings?.get("r")).toEqual(step.changes.b.timing);
  expect(step.morphs).toHaveLength(1);
});

test("Show and Hide fade sampled effects while empty text still uses its visible endpoint", () => {
  const item = {id:"title",kind:"object" as const,x:0,y:0,width:120,height:40,
    content:{kind:"text" as const,text:"Title"}};
  for (const show of [true,false]) {
    const before = {...item,show:!show}, after = {...item,show};
    const timing = {ease:"linear",duration:1};
    for (const track of [{x:200},{motion:{x:10,y:20}},{stretch:[2,2] as [number,number]},
      {rotationTiming:{...timing,spin:true}},{timing:{...timing,rgb:true}}]) {
      const patch = {show,timing,...track};
      const motion = {before:[before],after:[after],changes:{title:patch},morphs:[],
        duration:1,progress:.5,timings:new Map([["title",patch.timing]])};
      expect(fadePose(before,after,motion)).toBeUndefined();
      const empty = {...item,show:false,content:{...item.content,text:""}};
      expect(fadePose(show ? empty : before,show ? after : empty,motion)).toMatchObject({opacity:.5,content:item.content});
    }
  }
});

test("a new textbox and its first visible paragraph fade with the complete destination style", () => {
  const animation = structuredClone(emptyAnimation);
  animation.sequences.a = [{id:"key", name:"", automatic:false, delay:0}];
  const step = entrance(animation, "key");
  const box = {x:0,y:0,width:900,height:300};
  const style = {...defaultText, fill:"#B9314F", effect:"shadow" as const, blur:12,
    typography:{...defaultText.typography!, face:"bold" as const, size:46}};
  for (const start of ["introduced","empty","transparent","paragraph"]) {
    animation.introduced = start === "introduced" ? {title:"key"} : {};
    const scene: Scene = {...emptyScene, order:["a"], slides:{a:{...box,name:"Slide"}},
      objectOrder:["title"], animation, objects:{title:{...box,parent:"a",style:defaultText,
        content:{kind:"text",text:start === "empty" ? "" : "Welcome"},
        opacity:start === "transparent" ? 0 : 1, paragraphs:[start === "paragraph" ? 0 : 1]}}};
    step.changes.title = {x:420,y:110,opacity:.8,paragraphs:[1],content:{text:"Welcome"},style,
      timing:{ease:"linear",duration:1}};
    const [cue] = successors(scene,beginning(scene));
    const before = playbackPose(scene,beginning(scene),"a")();
    const after = playbackPose(scene,cue,"a")();
    const motion = {before,after,...intervalMotion(scene,cue,after)};
    for (const progress of [0,.25,.5,.75,1]) {
      const pose = fadePose(before[1],after[1],{...motion,progress});
      expect(pose).toEqual({...after[1],opacity:.8*progress,show:progress>0});
      expect(pose?.style).toMatchObject(style);
    }
    step.changes.title.appear = "wipe";
    expect(fadePose(before[1],after[1],{...motion,progress:.5})).toBeUndefined();
  }
});

import { visibleSlide } from "../src/api/visible-slide";

test("Preview breaks near ties under the pointer using visible area at the current zoom", async () => {
  const slide = {width:200,height:200,y:0,name:null,children:[]};
  const view = { ...deck, order:["a","b"], slides:{a:{...slide,x:0},b:{...slide,x:220}}, viewport:{x:-10,y:0,zoom:.5} };
  expect(await visibleSlide(view,240,100,{x:20,y:10})).toBe("a");
  expect(await visibleSlide(view,240,100,{x:95,y:10})).toBe("b");
  view.viewport.x = -12;
  expect(await visibleSlide(view,240,100,{x:20,y:10})).toBe("b");
  expect(await visibleSlide(view,240,100)).toBe("b");
});

import { defaultLayout } from "../src/api/frame";

test("resolved frames export as nested editable shapes without changing the source pose", () => {
  const slide = { id: "s", kind: "slide" as const, x: 2400, y: 120, width: 1920, height: 1080 };
  const outer = { ...slide, kind: "object" as const, id: "outer", groups: ["collection"],
    content: { kind: "frame" as const, layout: { ...defaultLayout, radius: 20 } } };
  const inner = { ...outer, id: "inner", frame: "outer", width: 400 };
  const child = { ...inner, frame: "inner", id: "child", x: 2440, content: { kind: "circle" as const } };
  const layers = presentationLayers([slide, outer, inner, child]);
  const items = editableSlide(layers, slide)?.patch.insertions?.map(row => row.item);
  expect(items?.[0]).toMatchObject({ content: { kind: "rectangle" }, style: { radius: 20, fill: "#FFFFFF" } });
  expect(items?.[1].groups).toEqual(["collection", "frame:outer", "frame:inner"]);
  expect(items?.[2]).toMatchObject({ x: 40, y: 0, groups: items?.[1].groups, content: { kind: "circle" } });
  expect(outer.content.kind).toBe("frame");
  expect(child.frame).toBe("inner");
  const build = { automatic: false, delay: 0, effects: [{ target: "child", period: 800, show: true }] };
  expect(editableSlide(layers, slide, [build])?.patch.insertions?.[2].item.groups).toEqual([]);
  outer.content.layout.clip = true;
  expect(editableSlide(presentationLayers([slide, outer, inner, child]), slide)).toBeUndefined();
});

test("a frame entrance reveals its group and leaves individually hidden children out", () => {
  const animation = structuredClone(emptyAnimation);
  animation.sequences.s = [{id:"k", name:"", automatic:false, delay:0}];
  const step = entrance(animation, "k");
  step.changes.f = { show: true, timing: { ease: "linear", duration: .5 } };
  const box = { x: 0, y: 0, width: 800, height: 450, parent: "s" };
  const child = { ...box, frame: "f", content: { kind: "circle" as const } };
  const scene: Scene = { ...emptyScene, animation, order: ["s"], objectOrder: ["f", "a", "b"],
    slides: { s: { ...box, name: null, children: ["f"] } },
    objects: { f: { ...box, show: false, content: { kind: "frame", layout: defaultLayout } },
      a: child, b: { ...child, show: false } } };
  const cue = { owner:"s", index:1 };
  const after = playbackPose(scene, cue, "s")();
  const motion = intervalMotion(scene, cue, after);
  expect(motion.timings.get("a")).toEqual({ ease:"linear", duration:.5 });
  expect(motion.changes.a.show).toBe(true);
  expect(step.changes.a).toBeUndefined();
  const page = editableBuilds(scene, "s");
  expect(page?.patch.insertions?.map(item => item.key)).toEqual(["f", "a"]);
  expect(page?.builds?.[0].effects).toMatchObject([{ group: "frame:f", show: true, period: 500 }]);
  expect(playbackPose(scene, { owner: "s", index: 0 }, "s")()[2].show).toBe(false);
  step.changes.a = { show: false, timing: { ease: "cut" } };
  const simultaneous = editableBuilds(scene, "s");
  expect(simultaneous?.builds?.[0].effects.map(effect => effect.target)).toEqual(["f"]);
  expect(simultaneous?.patch.insertions?.map(row => row.key)).toEqual(["f"]);

  delete step.changes.a;
  animation.introduced.b = "next";
  animation.sequences.s.push({id:"next", name:"", automatic:true, delay:.3}, {id:"end", name:"", automatic:false, delay:0});
  entrance(animation, "end").changes.f = { show: false, timing: { ease: "linear", duration: .7 } };
  const split = editableBuilds(scene, "s");
  expect(split?.patch.insertions?.map(row => row.key)).toEqual(["f", "a", "b"]);
  expect(split?.builds?.map(build => build.effects.map(e => [e.target, e.show, e.period]))).toEqual([
    [["f",true,500], ["a",true,500]], [["b",true,1]], [["f",false,700], ["a",false,700], ["b",false,700]],
  ]);
  expect(split?.builds?.[1]).toMatchObject({automatic:true, delay:300});
  expect(animation.transitions.next).toBeUndefined();
});

test("a heading-only entrance shares its build with timed entrances without modifying the source", () => {
  const animation = structuredClone(emptyAnimation);
  animation.sequences.s = [{id:"k", name:"", automatic:false, delay:0}];
  animation.introduced = { a:"k", b:"k", elsewhere:"other" };
  const step = entrance(animation, "k");
  step.changes.b = { appear:"fade", timing:{ease:"linear", duration:.35, offset:.2} };
  const original = structuredClone(animation);
  const layers = ["s","a","b"].map(id => ({ id, x:0, y:0, width:20, height:20 }));
  const effects = nativeBuilds(animation, "s", layers)?.[0].effects;
  expect(effects?.find(e => e.target === "a")).toEqual({target:"a", show:true, period:1});
  expect(effects?.find(e => e.target === "b")).toMatchObject({show:true, filter:"fade", period:350, offset:.2});
  expect(animation).toEqual(original);
});

import { frameBuilds } from "../src/player/powerpoint-frames";

test("only groups with an independently targeted descendant split into simultaneous effects", () => {
  const box = { x:0, y:0, width:100, height:100, kind:"object" as const };
  const layers = [{ ...box, id:"left" }, { ...box, id:"child", frame:"left" },
    { ...box, id:"right" }, { ...box, id:"other", frame:"right" }];
  const hide = { show:false, period:100 };
  const plan = frameBuilds(layers, [
    { delay:0, automatic:false, effects:[{ ...hide, target:"child" }] },
    { delay:500, automatic:true, effects:[] },
    { delay:50, automatic:true, effects:[{...hide, target:"left"}, {...hide, target:"right", group:"frame:right"}] },
  ], new Set(["left", "right"]));
  expect(plan?.grouped).toEqual(new Set(["right"]));
  expect(plan.tracks[1]).toEqual({delay:500, automatic:true, effects:[]});
  expect(plan.tracks[2].effects.map(e => e.target).sort()).toEqual(["left","right"]);
});

test("video resamples every motion frame through a stalled display and a delayed start", () => {
  const cue = {...beginning(deck), delay: 0.5, duration: 2};
  const frames = Array.from({length:121}, (_, i) => i);
  const samples = Array.from(timeline({"b/0":frames}, [{cue, at:100, deadline:2600, black:false}], 3100));
  expect(samples.length).toBe(180);
  expect(samples.slice(30,151).map(s => s.frame)).toEqual(frames);
  expect(samples.reduce((sum,s) => sum + s.duration, 0)).toBe(3_000_000);
  expect(samples.at(-1)?.frame).toBe(120);
});

test("an immediate stop after a final cut or blackout keeps the last accepted change", () => {
  const cue = beginning(deck);
  const opening = { cue, at: 0, deadline: 0, black: false };
  const cut = { ...opening, cue: { ...cue, index: 1, automatic: true }, at: 101 };
  const clips = { "b/0": [0], "b/1": [1] };
  for (const black of [false, true]) {
    const video = Array.from(timeline(clips, [opening, { ...cut, black }], 102));
    expect(video.map(sample => sample.frame)).toEqual([0, 0, 0, 0, 0, 0, 0, black ? null : 1]);
    expect(video.at(-1)?.count).toBe(8);
  }
});

test("a stop at the animation deadline includes its endpoint but an early stop does not", () => {
  const cue = { ...beginning(deck), duration: .1 };
  const clips = { "b/0": [0, 1, 2, 3, 4, 5, 6] };
  const take = [{ cue, at: 1000, deadline: 1100, black: false }];
  expect(Array.from(timeline(clips, take, 1100), s => s.frame)).toEqual(clips["b/0"]);
  expect(Array.from(timeline(clips, take, 1099), s => s.frame)).toEqual([0, 1, 2, 3, 4, 5]);
});

test("video preserves blackout, skip to end, route and back navigation", () => {
  const cue = {...beginning(deck), link:"z", duration:1};
  const event = {cue, at:0, deadline:1000, black:false};
  const take = [event, {...event, at:50, black:true}, {...event, at:100, deadline:0},
    {...event, at:150, cue:beginning(deck), deadline:0}];
  expect(Array.from(timeline({"link/z":[1,2], "b/0":[3]}, take, 200), s=>s.frame))
    .toEqual([1,1,1,null,null,null,2,2,2,3,3,3]);
});

test("live motion stays on cadence when refreshes fall just before the deadline", () => {
  const frames = Array.from({ length: 43 }, (_, i) => i);
  const cue = { ...beginning(deck), duration: .7 };
  let shown = 0;
  for (let i = 1; i <= 42; i++) {
    const fraction = cueProgress(cue, 700, i * 1000 / 60 - 4);
    shown = nextFrame(frames, shown, fraction);
    expect(shown).toBe(i);
  }
  expect(nextFrame(frames, 41, .98)).toBe(41);
  expect(nextFrame(frames, 40, .999)).toBe(41);
  expect(nextFrame(frames, 41, .999, true)).toBe(41);
  expect(nextFrame(frames, 41, 1, true)).toBe(42);
});

test("a late refresh can pass identical holds but never a distinct pose", () => {
  const frames = [0, 0, 0, 1, 2, 2, 3];
  let shown = 0;
  expect(nextFrame(frames, shown, 0)).toBe(0);
  expect([1, 1, 1].map(time => shown = nextFrame(frames, shown, time))).toEqual([3, 4, 6]);
  expect(nextFrame([0,1],0,0.99)).toBe(0);
});

test("a click between movie ticks retains the first moving pose", () => {
  const cue = {...beginning(deck), duration:1};
  const frames = Array.from({length:61}, (_, i) => i);
  const events = [{cue:beginning(deck),at:0,deadline:0,black:false},
    {cue,at:3,deadline:1003,black:false}];
  expect(Array.from(timeline({"b/0":frames}, events, 1020), s=>s.frame)).toEqual([60,...frames]);
});

test("fractional durations keep every motion sample regardless of click phase or delay", () => {
  for (const duration of [.001, .017, .101, .333, .999]) {
    for (const delay of [0, .007, .124]) {
      const cue = {...beginning(deck), duration, delay};
      const frames = Array.from(samples(cue), (_, i) => i);
      for (let at = 1; at <= 17; at++) {
        const deadline = at + (delay + duration) * 1000;
        const take = [{cue, at:0, deadline:0, black:false}, {cue, at, deadline, black:false}];
        const video = Array.from(timeline({"b/0":frames}, take, deadline + 50), s => s.frame);
        const first = Math.ceil((at + delay * 1000) * 60 / 1000);
        expect(video.slice(first, first + frames.length)).toEqual(frames);
      }
    }
  }
});

test("a click exactly on a video tick retains every pose at any clock origin", () => {
  const cue = {...beginning(deck), duration: 0.1 + 0.2};
  const frames = Array.from(samples(cue), (_, i) => i);
  expect(frames.length).toBe(19);
  for (const start of [0, 1000, 3_600_000]) {
    for (let tick = 0; tick < 60; tick++) {
      const at = start + tick * 1000 / 60;
      const events = [{cue, at:start, deadline:0, black:false},
        {cue, at, deadline:at + cue.duration * 1000, black:false}];
      const stop = start + (tick + frames.length) * 1000 / 60;
      const video = Array.from(timeline({"b/0":frames}, events, stop), s => s.frame);
      expect(video.slice(tick)).toEqual(frames);
    }
  }
});

test("jump preparation decodes only distinct images visible in the destination pose", () => {
  const cue = beginning(deck);
  const film: Film = {
    clips: { [clipKey(cue)]: [0, 4], "link/z": [4, 0] },
    images: ["old", "chart", "logo"], pages: [], values: [],
    nodes: [
      {tag:"image", svg:true, attrs:{href:"image/0"}, children:[]},
      {tag:"image", svg:true, attrs:{href:"image/1"}, children:[]},
      {tag:"image", svg:true, attrs:{href:"image/2"}, children:[]},
      {tag:"g", svg:true, attrs:{id:"group"}, children:[1,2]},
      {tag:"svg", svg:true, attrs:{id:"stage"}, children:[3,3,1,5]},
      "title",
    ],
  };
  expect(frameImages(film, cue, true)).toEqual(new Set(["old","chart","logo"]));
  expect(frameImages(film, cue)).toEqual(new Set(["chart","logo"]));
  expect(frameImages(film, {...cue,link:"z"})).toEqual(new Set(["old"]));
});

test("recorded playback waits for the selected branch and releases pictures from the old route", async () => {
  const original = globalThis.Image;
  const decoded: string[] = [];
  let release!: () => void;
  const slow = new Promise<void>(resolve => { release = resolve; });
  globalThis.Image = class {
    src = "";
    get complete() { return decoded.includes(this.src); }
    get naturalWidth() { return this.complete && this.src !== "missing" ? 32 : 0; }
    async decode() {
      decoded.push(this.src);
      if (this.src === "middle") await slow;
      if (this.src === "missing") throw new Error("missing");
    }
  } as unknown as typeof Image;
  try {
    const images = ["current", "middle", "left", "missing"];
    const film: Film = {
      clips: {"b/1":[0], "link/y":[0,1,1,2], "link/z":[0,3]},
      images, pages: [], values: [],
      nodes: images.map((_, i) => ({tag:"image", svg:true, attrs:{href:"image/"+i}, children:[]})),
    };
    const projector = {film, originals: images, pictures:new Map(), screens:new Set<(progress:number)=>void>()};
    const current = {...beginning(deck), index:1};
    const [left, right] = successors(deck, current);
    await prepareImages(projector, frameImages(film, current));
    const pending = preparePlayback(projector, deck, current, left);
    expect(pending).toBeDefined();
    expect(preparePlayback(projector, deck, current, left)).toBeDefined();
    await preparePlayback(projector, deck, current, right);
    expect([...projector.pictures.keys()]).toEqual(["current", "missing"]);
    release();
    await pending;
    expect(preparePlayback(projector, deck, current, right)).toBeUndefined();
    expect(decoded).toEqual(images);
    expect(preparePlayback(projector, deck, current, left)).toBeUndefined();
    await preparePlayback(projector, deck, current, right);
    expect(decoded).toEqual([...images, "missing"]);
  } finally {
    if (original) globalThis.Image = original;
    else Reflect.deleteProperty(globalThis, "Image");
  }
});

test("presenter time survives gaps between displays and retains fractional seconds across pauses", () => {
  const clock = new PresenterClock(100);
  clock.toggle(1950);
  expect(clock.paused).toBe(true);
  expect(clock.seconds(8000)).toBe(1);
  clock.toggle(9000);
  expect(clock.seconds(9150)).toBe(2);
  clock.reset(9150);
  expect(clock.seconds(11150)).toBe(2);
  clock.toggle(11200);
  clock.reset(12000);
  expect(clock.paused).toBe(true);
  expect(clock.seconds(20000)).toBe(0);
  clock.toggle(20100);
  expect(clock.seconds(21100)).toBe(1);
});
