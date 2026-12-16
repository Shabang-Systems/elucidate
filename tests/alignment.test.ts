import { expect, test } from "bun:test";
import { inset } from "../src/api/frame";
import { buildIndex, snapBox, snapEdges } from "../src/api/alignment";

const base = { x: 0, y: 0 };
const box = { ...base, width: 100, height: 50 };

test("edge capture, hysteresis and release are in screen pixels", () => {
  const index = buildIndex([["reference", box]]);
  for (const zoom of [0.25, 1, 8]) {
    const move = (pixels: number, held?: ReturnType<typeof snapBox>) =>
      snapBox({ ...box, x: 100 + pixels / zoom, y: 500 }, index, base, zoom, -1, held);
    expect(move(5).x).toBeUndefined();
    const captured = move(4);
    expect(captured.origin.x).toBe(100);
    expect(move(8, captured).origin.x).toBe(100);
    expect(move(9, captured).x).toBeUndefined();
  }
});

test("local centers use world coordinates and ignore the dragged object", () => {
  const index = buildIndex([["frame", { ...box, width: 1920, height: 1080 }], ["moving", box]]);
  const origin = { x: -200, y: 300 };
  const snap = snapBox({ ...box, x: 709, y: 817 }, index, origin, 1, 1);
  expect(snap.origin).toEqual({ x: 710, y: 815 });
  const lone = buildIndex([["moving", box]]);
  expect(snapBox(box, lone, base, 1, 0, snap).x).toBeUndefined();
});

test("equal spacing extends in either direction through a full row or column of eight", () => {
  for (const axis of ["x", "y"] as const) {
    const step = (axis === "x" ? box.width : box.height) + 20;
    const index = buildIndex(Array.from({ length: 8 }, (_, i) => [String(i), { ...box, [axis]: i * step }]));
    for (const slot of [0, 3, 7]) {
      const raw = { ...box, [axis]: slot * step + 3 };
      const snap = snapBox(raw, index, base, 1, slot);
      expect(snap.origin[axis]).toBe(slot * step);
      expect(snap[axis]?.spacing?.gaps).toHaveLength(7);
      for (const [a, b] of snap[axis]!.spacing!.gaps) expect(b - a).toBe(20);
    }
  }
});

test("spacing uses edge gaps across unequal widths and stops at an irregular neighbor", () => {
  const index = buildIndex([
    ["unrelated", { ...box, x: -180 }],
    ["a", box],
    ["b", { ...box, x: 120, width: 70 }],
    ["other row", { ...box, x: 100, y: 200 }],
  ]);
  const snap = snapBox({ ...box, x: 213 }, index, base, 1, -1);
  expect(snap.origin.x).toBe(210);
  expect(snap.x?.spacing?.gaps).toHaveLength(2);
});

test("midpoint insertion snaps between two boxes even without a prior gap", () => {
  const index = buildIndex([["a", box], ["b", { ...box, x: 260 }]]);
  const snap = snapBox({ ...box, x: 132 }, index, base, 1, -1);
  expect(snap.origin.x).toBe(130);
  expect(snap.x?.spacing?.gaps).toEqual([[100, 130], [230, 260]]);
});

test("a slide below the middle of three uses the centerline even after catching a neighboring edge", () => {
  const frame = { ...box, width: 360, height: 202.5 };
  const index = buildIndex([["left", frame], ["middle", { ...frame, x: 368 }], ["right", { ...frame, x: 736 }]]);
  const approach = snapBox({ ...frame, x: 360, y: 220 }, index, base, 1, -1);
  const snap = snapBox({ ...frame, x: 368, y: 220 }, index, base, 1, -1, approach);
  expect(snap.origin.x).toBe(368);
  expect(snap.x?.anchor[0]).toBe(548);
  expect(snap.x?.offset).toBe(180);
  const horizontal = snapBox({ ...frame, x: 1100, y: 1 }, index, base, 1, -1);
  expect(horizontal.y?.offset).toBe(101.25);
});

test("frame drawing snaps both ends, resizing only snaps the moving edges", () => {
  const index = buildIndex([["slide", { ...box, width: 1920, height: 1080 }],
    ["peer", { ...box, x: 400, y: 300 }], ["self", { ...box, x: 395, y: 295 }]]);
  const base = { x: -80, y: 160 };
  const origin = { x: -75, y: 165 };
  const context = { index, excluded: new Set([2]), base, origin };
  const raw = { ...origin, width: 390, height: 290 };
  expect(snapEdges(raw, context, 0.5).bounds).toEqual({ ...base, width: 400, height: 300 });
  expect(snapEdges(raw, context, 0.5, [1, 0]).bounds).toEqual({ ...raw, width: 395 });
  expect(snapEdges(raw, context, 0.5, [-1, -1]).bounds).toEqual({ ...base, width: 395, height: 295 });
  expect(snapEdges(raw, context, 1).bounds).toEqual(raw);
});

test("a frame touches its neighbor even when the slide center is closer", () => {
  const index = buildIndex([
    ["slide", { x: 32, y: 87, width: 640, height: 360 }],
    ["peer", { x: 60, y: 130, width: 191, height: 170 }],
  ]);
  const raw = { x: 254, y: 132, width: 199, height: 170 };
  const centered = snapBox(raw, index, base, 1, -1);
  expect(centered.origin.x).toBe(252.5);
  expect(snapBox(raw, index, base, 1, -1, centered, true).origin).toEqual({ x: 251, y: 130 });
});

test("nested resize captures the immediate content bounds from either side at any zoom", () => {
  const outer = { x: 84.25, y: 42.5, width: 687.55115, height: 224 };
  const frame = inset(inset(outer, [10, 12, 10, 12]), [2, 8, 2, 8]);
  expect(frame).toEqual({ x: 104.25, y: 54.5, width: 647.55115, height: 200 });
  const index = buildIndex([["neighbor", { ...frame, width: frame.width + 1 }]]);
  for (const zoom of [0.25, 1, 4]) {
    for (const side of [-1, 1]) {
      const delta = 3 / zoom;
      const raw = { ...frame, width: frame.width + delta, x: frame.x - (side < 0 ? delta : 0) };
      const context = { index, base, excluded: -1, origin: { x: raw.x, y: raw.y } };
      const captured = snapEdges(raw, context, zoom, [side, 0], frame);
      expect(captured.bounds).toEqual(frame);
      expect(captured.snap.x?.fit).toBe(true);
      expect(captured.snap.y).toBeUndefined();
      expect(snapEdges(raw, context, 2 * zoom, [side, 0], frame).snap.x?.fit).toBeFalsy();
    }
  }
});
