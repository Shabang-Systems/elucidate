import { expect, test } from "bun:test";
import { beginBend, pullAnchor, splitSegment } from "../src/api/bend";
import { motionOffset, motionPath, saveMotion } from "../src/api/cels/motion";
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
