import { mergeFields } from "../src/api/cels/values";
import { expect, test } from "bun:test";
import { beginBend, pullAnchor, splitSegment } from "../src/api/bend";
import { motionTravel } from "../src/api/cels/motion-travel";
import { motionDestination, motionOffset, motionPath, motionProgress, moveWaypoint, saveMotion } from "../src/api/cels/motion";
import { incoming } from "../src/api/path";

test("subdividing a curved movement keeps every sampled position and time", () => {
  const start = { x: 20, y: 80 }, end = { x: 450, y: 110 };
  const old = { x: 30, y: -210 };
  const { nodes } = motionPath(start, end, old);
  const split = splitSegment(nodes, false, { x: 160, y: 0 })!;
  const motion = saveMotion(split.nodes, [0, split.t, 1]);
  for (let i = 0; i <= 100; i++) {
    for (const axis of ["x", "y"] as const) {
      expect(motionOffset(motion, i/100, axis)).toBeCloseTo(motionOffset(old, i/100, axis), 8);
    }
  }
  const path = motionPath(start, end, motion);
  const bend = beginBend(path.nodes, false, { x: 80, y: 30 });
  const bent = saveMotion(bend({ x: 80, y: 120 }, false), path.times);
  expect(motionOffset(bent, split.t/2, "y")).toBeGreaterThan(motionOffset(motion, split.t/2, "y"));
  expect(motionOffset(bent, 0.9, "y")).toBeCloseTo(motionOffset(motion, 0.9, "y"));
});

test("the movement edge reaches the full destination on a partial repeat or reversal", () => {
  const slide = { x: 1500, y: -600 };
  const start = { x: 1600, y: -550, width: 100, height: 80 };
  const halfway = { ...start, x: 1800, y: -400, width: 150 };
  const patch = { x: 500, width: 200 };
  for (const timing of [{ ease: "linear", cycles: 1.5 }, { ease: "ease", autoReverse: true }]) {
    const rest = timing.autoReverse ? start : halfway;
    expect(motionDestination(start, rest, slide, { ...patch, timing })).toEqual({ x: 2100, y: -510 });
  }
  expect(motionDestination(start, halfway, slide)).toEqual({ x: 1875, y: -360 });
});

test("splitting a paced bend preserves travel and pulling a mirrored tangent updates both segments", () => {
  const slide = { width: 960, height: 540 };
  const start = { x: 100, y: 100 }, end = { x: 700, y: 100 };
  const original = motionTravel([
    { ...start, handle: { x: 0, y: 350 } },
    { ...end, incoming: { x: 0, y: 100 } },
  ], slide, start)!;
  const split = splitSegment(motionPath(start, end, original).nodes, false, { x: 260, y: 280 })!;
  const divided = motionTravel(split.nodes, slide, start)!;
  expect(divided.nodes[1].at).toBeGreaterThan(split.t);
  for (let i = 0; i <= 100; i++) {
    const [a, b] = [original, divided].map(path => {
      const p = motionProgress(path, i/100);
      return { x: 600*p + motionOffset(path, p, "x"), y: motionOffset(path, p, "y") };
    });
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(.5);
  }
  const pulled = pullAnchor(split, { x: 320, y: 170 }, false);
  const edited = motionTravel(pulled, slide, start)!;
  const explicit = pulled.slice();
  explicit[1] = { ...pulled[1], incoming: incoming(pulled[1]) };
  expect(edited).toEqual(motionTravel(explicit, slide, start)!);
  for (const i of [0, 1]) expect(edited.nodes[i].pace).not.toEqual(divided.nodes[i].pace);
});

test("splitting a closing segment preserves the neighboring mirrored handle", () => {
  const path = [{ x: 0, y: 0 }, { x: 80, y: 80 }, { x: 100, y: 0, handle: { x: -10, y: -30 } }];
  const { nodes, first } = splitSegment(path, true, { x: 50, y: -10 })!;
  expect(first).toBe(2);
  expect(nodes).toHaveLength(4);
  expect(incoming(nodes[2])).toEqual(incoming(path[2]));
  expect(nodes[1]).toEqual(path[1]);
  expect(splitSegment(path, true, path[0])).toBeUndefined();
});

test("pulling a waypoint mirrors its handles and preserves later separation", () => {
  const start = { x: 0, y: 0 }, end = { x: 300, y: 0 };
  const split = splitSegment(motionPath(start, end).nodes, false, { x: 150, y: 0 })!;
  const knots = pullAnchor(split, { x: 180, y: 40 }, false);
  const times = [0, split.t, 1];
  const { nodes } = motionPath(start, end, saveMotion(knots, times));
  expect(nodes[1].handle).toEqual({ x: 30, y: 40 });
  expect(nodes[1].incoming).toEqual({ x: -30, y: -40 });
  nodes[1] = { ...nodes[1], independent: true, incoming: { x: -10, y: 25 } };
  expect(motionPath(start, end, saveMotion(nodes, times)).nodes[1]).toEqual(nodes[1]);
});

test("a changed anchor count keeps the old contour and reaches the new contour continuously", () => {
  const a = { kind: "path", closed: true, nodes: [
    { x: 0, y: 0, handle: { x: 0.3, y: 0.3 } }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 },
  ] };
  const b = { ...a, nodes: [
    { x: 0, y: 0 }, { x: 0.25, y: 0.5 }, { x: 0.75, y: 0.5 },
    { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0.2, y: 0.5 },
  ] };
  for (const [start, end] of [[a, b], [b, a]]) {
    const nodes = mergeFields(start, end, 0.5).nodes as typeof b.nodes;
    expect(nodes).toHaveLength(7);
    expect(nodes[1].y).toBeCloseTo(0.25 + 0.3 * 2 / 9, 8);
    expect(nodes[3].x).toBe(1);
    expect(nodes[6].x).toBeCloseTo(0.04375, 8);
    expect(mergeFields(start, end, 0)).toEqual(start);
    expect(mergeFields(start, end, 1)).toEqual(end);
  }
});

test("splitting a waypoint keeps both tangents and rejoins from either side without retiming", () => {
  const start = { x: 0, y: 0 }, end = { x: 400, y: 0 };
  const knot = { x: 120, y: 0, handle: { x: 60, y: 10 }, incoming: { x: -40, y: 10 } };
  const landing = { x: 240, y: 90 };
  const options = { separate: true, radius: 6, drop: true };
  const split = moveWaypoint([start, knot, end], [0, .3, 1], 1, landing, options);
  const motion = saveMotion(split.nodes, split.times);
  const { nodes, times } = motionPath(start, end, motion);
  expect(times).toEqual([0, .3, .3, 1]);
  expect(nodes[1].incoming).toEqual(knot.incoming);
  expect(nodes[2]).toMatchObject({ ...landing, move: true, handle: knot.handle });
  expect(motionOffset(motion, .29999, "y")).toBeCloseTo(0);
  expect(motionOffset(motion, .30001, "y")).toBeCloseTo(90);
  for (const index of [1, 2]) {
    const target = nodes[3-index];
    const near = { x: target.x + 4, y: target.y };
    const preview = moveWaypoint(nodes, times, index, near, { ...options, drop: false });
    expect(preview.nodes).toHaveLength(4);
    expect(preview.nodes[index].x).toBe(target.x);
    const joined = moveWaypoint(nodes, times, index, near, { ...options, separate: false });
    expect(joined.times).toEqual([0, .3, 1]);
    expect(joined.nodes[1]).toEqual({ ...knot, x: target.x, y: target.y, independent: true });
  }
});
