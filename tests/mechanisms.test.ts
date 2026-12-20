import { expect, test } from "bun:test";
import { emptyAnimation, entrance } from "../src/api/animation";
import { driveField, driveObject } from "../src/api/cels/drive";
import { solveWidgets } from "../src/api/cels/solve";

function mechanism() {
  const data = structuredClone(emptyAnimation);
  const step = entrance(data, "slide");
  for (const [i, id] of ["red", "blue", "wheel"].entries()) {
    const distance = [170, 490, 153][i];
    const x = i * 100;
    step.changes[id + "top"] = { widget: "handle", x, y: 0, locks: { x: true, y: true } };
    step.changes[id + "tip"] = { widget: "handle", x, y: distance, locks: {} };
    step.changes[id] = {
      widget: "measure", a: id + "top", b: id + "tip", distance, angle: 90,
      locks: { distance: id !== "blue", angle: id !== "wheel" },
    };
  }
  step.connect = [
    { id: "turn", source: "blue", target: "wheel", property: "distance", targetProperty: "angle", factor: -0.5, offset: 245 },
    { id: "sum", source: "red", target: "blue", property: "distance", factor: -1, offset: 660 },
  ];
  return { data, step };
}

test("new locks start at arrival while existing axes keep solving during travel", () => {
  const { data, step } = mechanism();
  data.sequences.slide = [{ id: "arrival", name: "", automatic: false, delay: 0 }];
  const target = entrance(data, "arrival");
  target.changes.red = { ...step.changes.red, angle: 0 };
  step.changes.red.locks = { distance: true };
  for (const t of [0, .5, .999]) {
    const tip = solveWidgets(data, "slide", 1, {}, t).get("redtip")!;
    expect(tip.x).toBeCloseTo(0);
    expect(tip.y).toBeCloseTo(170);
  }
  expect(solveWidgets(data, "slide", 1, {}, 1).get("redtip")!.x).toBeCloseTo(170);
});

test("pulling either end edits the same channel and propagates through out-of-order links", () => {
  for (const [handle, y] of [["redtip", 50], ["bluetip", -50]] as const) {
    const { data, step } = mechanism();
    const edit = driveObject(data, "slide", 0, {}, { handle }, { x: 0, y: 0 }, { x: 0, y })!;
    expect(edit.id).toBe("red");
    step.changes[edit.id] = edit.value;
    const points = solveWidgets(data, "slide", 0, {});
    expect(points.get("red")?.distance).toBeCloseTo(220);
    expect(points.get("blue")?.distance).toBeCloseTo(440);
    expect(points.get("wheel")?.angle).toBeCloseTo(25);
  }
});

test("editing a driven angle inverts the chain and respects the input travel limit", () => {
  const { data, step } = mechanism();
  step.changes.red.maximum = 300;
  const points = solveWidgets(data, "slide", 0, {});
  expect(driveField(points, step.connect, "wheel", "angle", 25)?.value.distance).toBeCloseTo(220);
  expect(driveField(points, step.connect, "wheel", "angle", 120)?.value.distance).toBe(300);
});

test("handle placement projects onto every rectangle edge and clamps past corners", async () => {
  const { widgetContours } = await import("../src/api/cels/crossings");
  const { nearestBorder } = await import("../src/api/bend");
  for (const width of [100, 240]) {
    const [outline] = widgetContours({ id: "box", kind: "object", content: { kind: "rectangle" },
      x: 20, y: 10, width, height: 100 });
    const points = outline.points;
    expect(nearestBorder(points, { x: 45, y: 6 }).point).toEqual({ x: 45, y: 10 });
    expect(nearestBorder(points, { x: 55, y: 105 }).point).toEqual({ x: 55, y: 110 });
    expect(nearestBorder(points, { x: 16, y: 83 }).point).toEqual({ x: 20, y: 83 });
    expect(nearestBorder(points, { x: width+25, y: 38 }).point).toEqual({ x: width+20, y: 38 });
    expect(nearestBorder(points, { x: 18, y: 7 }).distance).toBeCloseTo(Math.sqrt(13));
  }
});

test("releasing a drag holds solved followers until the authoritative pose arrives", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  if (!original) Object.defineProperty(globalThis, "window", { configurable: true, value: { innerWidth: 1000 } });
  try {
    const { slidesReducer, editScene, previewSolved, restoreScene } = await import("../src/api/slides");
    const { emptyScene } = await import("../src/api/scene");
    const box = { parent: null, x: 10, y: 20, width: 20, height: 30, content: { kind: "rectangle" as const } };
    const scene = { ...emptyScene, objectOrder: ["driver", "follower"], objects: { driver: box, follower: { ...box, x: 50 } } };
    const initial = slidesReducer(undefined, restoreScene(scene));
    const projected = { driver: { ...box, x: 30 }, follower: { ...box, x: 70 } };
    const release = previewSolved({ baseline: initial.objects, projected });
    const driven = slidesReducer(initial, release);
    expect(driven.objects.driver.x).toBe(30);
    expect(driven.objects.follower.x).toBe(70);
    const pointer = slidesReducer(initial, editScene({ type: "moveObjects", ids: ["driver"], delta: { x: 22, y: 0 } }));
    const held = slidesReducer(pointer, release);
    expect(held.objects.driver.x).toBe(32);
    expect(held.objects.follower.x).toBe(70);
    expect(slidesReducer(held, restoreScene(scene)).objects).toEqual(initial.objects);
  } finally {
    if (!original) Reflect.deleteProperty(globalThis, "window");
  }
});
