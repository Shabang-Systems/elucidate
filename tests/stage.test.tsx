import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import { emptyScene, type Scene } from "../src/api/scene";
import { emptyAnimation, entrance } from "../src/api/animation";
import { defaultLayout } from "../src/api/frame";
import { successors, type Cue } from "../src/player/sequence";

async function renderStage(deck: Scene, cue: Cue, progress: number) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const ratio = Object.getOwnPropertyDescriptor(globalThis, "devicePixelRatio");
  if (!ratio) Object.defineProperty(globalThis, "devicePixelRatio", { configurable: true, value: 1 });
  if (!original) Object.defineProperty(globalThis, "window", { configurable: true, value: Object.assign(new EventTarget(), { innerWidth: 1200 }) });
  try {
    const { store } = await import("../src/api/store");
    const { Stage } = await import("../src/player/stage");
    return renderToStaticMarkup(
      <Provider store={store}><Stage deck={deck} cue={cue} progress={progress}/></Provider>
    );
  } finally {
    if (!ratio) Reflect.deleteProperty(globalThis, "devicePixelRatio");
    if (!original) Reflect.deleteProperty(globalThis, "window");
  }
}

test("a delayed cut holds the outgoing final build even without a transition record", async () => {
  const page = { x: 0, y: 0, width: 1920, height: 1080, children: [], name: null };
  const animation = structuredClone(emptyAnimation);
  const deck: Scene = { ...emptyScene, order: ["a", "b"], animation, slides: {
    a: { ...page, width: 1080, background: "#551155" }, b: { ...page, x: 2400, background: "#3E7CB1" },
  } };
  animation.sequences.a = [{id: "last", name: "", automatic: false, delay: 0}];
  entrance(animation, "last").changes.a = { background: "#A0EEC0" };
  animation.slideLinks = { link: { from: "a", to: "b", delay: 1, automatic: false } };
  for (const explicit of [false, true]) {
    if (explicit) entrance(animation, "link").ease = "cut";
    const [cue] = successors(deck, { owner: "a", index: 1 });
    const held = await renderStage(deck,cue,0), landed = await renderStage(deck,cue,1);
    expect(held).toContain("#A0EEC0");
    expect(held).toContain('viewBox="2400 0 1080 1080"');
    expect(landed).toContain("#3E7CB1");
    expect(landed).toContain('viewBox="2400 0 1920 1080"');
  }
});

test("overlapping Move and Crossfade layers blend inside their own pair", async () => {
  const animation = structuredClone(emptyAnimation);
  const box = { x:0, y:0, width:400, height:200 };
  const deck: Scene = { ...emptyScene, animation, order:["s"], objectOrder:["shape"],
    slides:{ s:{ ...box, name:null, background:"#00FF00", children:["shape"] } },
    objects:{ shape:{ ...box, parent:"s", content:{kind:"rectangle"}, style:{fill:"#FF0000"} } } };
  animation.sequences.s = [{id:"k",name:"",automatic:false,delay:0}];
  const step = entrance(animation,"k");
  step.changes.shape = { style:{fill:"#0000FF"}, timing:{ease:"linear",duration:1} };
  for (const mode of ["move","crossfade"] as const) {
    step.morphs = [{from:"shape",to:"shape",mode,matching:"position",unit:"textbox"}];
    const [cue] = successors(deck,{owner:"s",index:0});
    const middle = await renderStage(deck,cue,.5);
    expect(middle).toMatch(/#00FF00.*isolation:isolate.*#FF0000.*mix-blend-mode:plus-lighter.*#0000FF/);
    expect(middle.split('opacity="0.5"')).toHaveLength(3);
    expect(await renderStage(deck,cue,1)).not.toContain("plus-lighter");
  }
});

test("a moving child finishes independently inside one fading frame", async () => {
  const animation = structuredClone(emptyAnimation);
  const box = { x:0, y:0, width:400, height:200, parent:"s" };
  const child = { ...box, frame:"inner", width:50, height:50, content:{kind:"rectangle" as const} };
  const deck: Scene = { ...emptyScene, animation, order:["s"], objectOrder:["f","inner","moving","hidden"],
    slides:{ s:{ ...box, name:null, children:["f"] } }, objects:{
      f:{ ...box, content:{kind:"frame", layout:defaultLayout} },
      inner:{ ...box, frame:"f", content:{kind:"frame", layout:defaultLayout} },
      moving:{ ...child, style:{fill:"#127654"} },
      hidden:{ ...child, show:false, style:{fill:"#123456"} },
    } };
  animation.sequences.s = [{id:"k",name:"",automatic:false,delay:0}];
  const step = entrance(animation,"k");
  step.changes.f = { show:false, disappear:"fade", timing:{ease:"linear",duration:1} };
  step.changes.inner = { y:30, timing:{ease:"linear",duration:.5} };
  step.changes.moving = { x:120, timing:{ease:"linear",duration:.25} };
  const [cue] = successors(deck,{owner:"s",index:0});
  for (const entering of [false,true]) {
    deck.objects.f.show = !entering;
    step.changes.f.show = entering;
    const image = await renderStage(deck,cue,.75);
    expect(image).toContain("#127654");
    expect(image).toContain('x="120"');
    expect(image).toContain('y="30"');
    expect(image).not.toContain("#123456");
    expect(image.split('opacity="' + (entering ? .75 : .25) + '"')).toHaveLength(2);
  }

  // Both endpoints hide the frame. A previous build swapped the visible children.
  animation.sequences.s.unshift({id:"swap",name:"",automatic:false,delay:0});
  entrance(animation,"swap").changes = { moving:{show:false}, hidden:{show:true} };
  step.changes.f.timing!.autoReverse = true;
  const [reverse] = successors(deck,{owner:"s",index:1});
  for (const t of [0,.25,.5,.75,1]) {
    const image = await renderStage(deck,reverse,t);
    expect(image.includes("#123456")).toBe(t > 0 && t < 1);
    expect(image).not.toContain("#127654");
    if (t === .25 || t === .75) expect(image.split('opacity="0.5"')).toHaveLength(2);
  }
});
