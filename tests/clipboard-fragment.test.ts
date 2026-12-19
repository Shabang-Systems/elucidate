import { expect, test } from "bun:test";
import { captureFragment, preparePaste, applyPaste } from "../src/api/clipboard/fragment";
import { emptyAnimation, entrance } from "../src/api/animation";
import { moveWaypoint, saveMotion } from "../src/api/cels/motion";
import { defaultLayout } from "../src/api/frame";
import type { Scene } from "../src/api/scene";

function deck(): Scene {
  const slide = { width: 800, height: 600, y: 100, name: null };
  const item = { parent: "one", x: 10, y: 20, width: 100, height: 50, groups: ["group"] };
  const animation = structuredClone(emptyAnimation);
  const frame = { name: "", automatic: false, delay: 0 };
  animation.sequences.one = [{ ...frame, id: "later" }];
  animation.sequences.group = [{ ...frame, id: "nested" }];
  entrance(animation, "nested").changes.a = { x: 130 };
  animation.introduced.child = "later";
  return { animation, order: ["one", "two"], slides: {
    one: { ...slide, x: 100, children: ["a", "child", "b"] },
    two: { ...slide, x: 1000, children: [] },
  }, objectOrder: ["a", "child", "b"], objects: {
    a: { ...item, content: { kind: "frame", layout: defaultLayout } },
    child: { ...item, groups: [], frame: "a", content: { kind: "text", text: "Hi" } },
    b: { ...item, x: 210, content: { kind: "rectangle" } },
  } };
}

test("frame children detach in world space and paste into existing slides", () => {
  const scene = deck();
  const child = captureFragment(scene, ["child"]);
  expect(child.objects.child).toMatchObject({ x: 110, y: 120, parent: null });
  expect(child.objects.child.frame).toBeUndefined();
  expect(child.animation?.introduced).toEqual({});
  const { fragment, ids } = preparePaste(scene, child, { x: 1300, y: 400 }, "two");
  applyPaste(scene, fragment);
  expect(scene.slides.two.children).toEqual(ids);
  expect(scene.objects[ids[0]]).toMatchObject({ x: 10, y: 20, parent: "two" });
  expect(scene.objects.child.frame).toBe("a");
  expect(captureFragment(scene, ["b"]).objects.b.groups).toEqual([]);
});

test("group tracks and frame descendants move with the selection on each paste", () => {
  const scene = deck();
  const source = captureFragment(scene, ["group"]);
  expect(source.objectOrder).toEqual(["a", "child", "b"]);
  expect(source.animation?.transitions.nested.changes.a.x).toBe(230);
  const { fragment, ids } = preparePaste(scene, source, { x: 1400, y: 325 }, "two");
  const [a, child, b] = fragment.objectOrder;
  expect(ids).toEqual([a, b]);
  expect(fragment.objects[a]).toMatchObject({ x: 10, y: 20 });
  expect(fragment.objects[child]).toMatchObject({ x: 10, y: 20, frame: a });
  const group = fragment.objects[a].groups![0];
  expect(fragment.objects[b].groups).toEqual([group]);
  expect(group).not.toBe("group");
  const frame = fragment.animation!.sequences[group][0].id;
  expect(fragment.animation!.transitions[frame].changes[a].x).toBe(130);
  applyPaste(scene, fragment);
  expect(scene.slides.two.children).toEqual([a, child, b]);
  expect(scene.animation?.transitions.nested.changes.a.x).toBe(130);
  const again = preparePaste(scene, source, { x: 0, y: 0 }, null);
  expect(again.ids[0]).not.toBe(a);
  expect(again.fragment.objects[again.ids[0]].x).toBe(-150);
});

test("only internal routes, objects, widgets and wires survive slide capture", () => {
  const scene = deck();
  const data = scene.animation!;
  data.start = "one";
  data.slideLinks = { route: { from: "one", to: "two", automatic: false, delay: 0 } };
  const step = entrance(data, "later");
  step.changes = { child: { x: 90 }, missing: { x: 100 },
    grip: { widget: "handle", object: "a" }, bad: { widget: "handle", object: "missing" } };
  const wire = { source: "grip", target: "b", property: "x", offset: 0 };
  step.connect = [{ ...wire, id: "valid" }, { ...wire, id: "invalid", target: "missing" }];
  step.disconnect = ["valid", "invalid"];
  const single = captureFragment(scene, ["one"]);
  expect(single.animation?.slideLinks).toBeUndefined();
  expect(Object.keys(single.animation!.transitions.later.changes)).toEqual(["child", "grip"]);
  const source = captureFragment(scene, ["one", "two"]);
  const { fragment, ids } = preparePaste(scene, source, { x: 0, y: 0 }, null);
  const [one, two] = ids;
  const [a, child, b] = fragment.objectOrder;
  const tracks = fragment.animation!;
  expect(tracks.start).toBeUndefined();
  expect(Object.values(tracks.slideLinks!)[0]).toMatchObject({ from: one, to: two });
  const frame = tracks.sequences[one][0].id;
  expect(tracks.introduced[child]).toBe(frame);
  const copied = tracks.transitions[frame];
  expect(copied.connect).toHaveLength(1);
  const link = copied.connect[0];
  expect(link.target).toBe(b);
  expect(copied.disconnect).toEqual([link.id]);
  expect(copied.changes[link.source].object).toBe(a);
  expect(copied.changes[child].x).toBe(90);
  applyPaste(scene, fragment);
  expect(scene.slides[one].children).toEqual([a, child, b]);
  expect(scene.animation?.start).toBe("one");
});

test("a repeated paste on the same slide is visibly offset", () => {
  const scene = deck();
  const source = captureFragment(scene, ["b"]);
  const point = { x: 1300, y: 400 };
  const first = preparePaste(scene, source, point, "two");
  applyPaste(scene, first.fragment);
  const next = preparePaste(scene, source, point, "two", first.previous);
  const a = scene.objects[first.ids[0]];
  expect(next.fragment.objects[next.ids[0]]).toMatchObject({parent:"two",x:a.x+24,y:a.y+24});
});

test("a missing equation preview travels as editable LaTeX without changing the source", async () => {
  const { encodeSelection, decodeSelection } = await import("../src/api/clipboard/package");
  const scene = deck();
  const source = String.raw`\frac{x}{2}`;
  const artwork = { src: "assets/missing.png", stamp: 17, x: 0, y: 0, width: 1, height: 1 };
  for (const id of ["child", "b"]) scene.objects[id].content = { kind: "math", source, artwork };
  const before = structuredClone(scene);
  const pasted = await decodeSelection(await encodeSelection(scene));
  expect(scene).toEqual(before);
  for (const id of ["child", "b"]) expect(pasted.objects[id].content).toEqual({ kind: "math", source });
  expect(pasted.animation).toEqual(scene.animation);

  // A required picture can refer to the exact same file as a preview.
  scene.objects.b.content = { kind: "image", src: artwork.src };
  await expect(encodeSelection(scene)).rejects.toThrow();
});

test("the clipboard carries slide-local placement across decks of different sizes", async () => {
  const { encodeSelection, decodeSelection } = await import("../src/api/clipboard/package");
  const source = deck();
  const json = await encodeSelection(captureFragment(source, ["b"]));
  const target = deck();
  Object.assign(target.slides.two, { x: -2100, y: 950, width: 1200 });
  target.objects.existing = { ...target.objects.b, parent: "two", groups: [] };
  target.objectOrder.push("existing");
  target.slides.two.children.push("existing");
  const { fragment, ids } = preparePaste(target, await decodeSelection(json), { x: 0, y: 0 }, "two");
  expect(fragment.objects[ids[0]]).toMatchObject({ parent: "two", x: 210, y: 20 });
  expect(fragment).not.toHaveProperty("sourceSlide");
});

test("copying a slide across decks preserves the jump and its timing in slide coordinates", () => {
  const source = deck();
  const jump = moveWaypoint([{ x:10, y:20 }, { x:90, y:20 }, { x:150, y:20 }], [0,.4,1], 1,
    { x:90, y:70 }, { separate:true, drop:true, radius:6 });
  const motion = saveMotion(jump.nodes, jump.times);
  entrance(source.animation!, "later").changes.b = { x:150, motion };
  const target: Scene = { order:[], slides:{}, objectOrder:[], objects:{} };
  const { fragment } = preparePaste(target, captureFragment(source, ["one"]), {x:2000,y:300}, null);
  applyPaste(target,fragment);
  const slide = target.order[0];
  const frame = target.animation!.sequences[slide][0].id;
  const id = target.objectOrder.find(key => target.objects[key].content.kind === "rectangle")!;
  expect(target.animation!.transitions[frame].changes[id].motion).toEqual(motion);
});
