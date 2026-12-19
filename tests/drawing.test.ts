import { expect, test } from "bun:test";
import { fitPath, pathData, pathEllipse, reverseKnots, smoothSketch } from "../src/api/path";
import { arcData, dragArc, fullCircle } from "../src/api/arc";
import { joinPaths } from "../src/api/join";
import { editScene, emptyScene } from "../src/api/scene";
import { beginBend } from "../src/api/bend";

test("straight lines keep finite bounds and their centerline in both orientations", () => {
  const horizontal = fitPath("line", [{ x: 90, y: 20 }, { x: 10, y: 20 }], false);
  expect(horizontal).toMatchObject({ x: 10, y: 19.5, width: 80, height: 1 });
  expect(pathData(horizontal.content.nodes, false, 80, 1)).toBe("M80 0.5L0 0.5");
  const vertical = fitPath("line", [{ x: 1, y: 100 }, { x: 1, y: 0 }], false);
  expect(vertical.content.nodes[0].x).toBe(0.5);
});

test("curve bounds include cubic extrema and sketches keep their endpoints", () => {
  const curve = fitPath("pen", [
    { x: 0, y: 0, handle: { x: 0, y: 100 } },
    { x: 100, y: 0, handle: { x: 0, y: -100 } },
  ], false);
  expect(curve.height).toBeCloseTo(75);
  const sketch = smoothSketch([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 6, y: 9 }]);
  expect(sketch[1].handle).toEqual({ x: 1, y: 1.5 });
  expect(sketch[0].handle).toBeUndefined();
  expect(pathData(sketch, true)).toEndWith("Z");
});

test("a ring opens into a sector and closes without a radial stroke", () => {
  const ring = dragArc(fullCircle, "ratio", { x: 30, y: 40 }, 100);
  expect(ring.ratio).toBe(50);
  expect(arcData(ring, 100)).not.toContain("L");
  const sector = dragArc(ring, "sweep", { x: 0, y: -100 }, 100);
  expect(sector.sweep).toBe(270);
  expect(arcData(sector, 100)).toContain("L");
  expect(dragArc(sector, "sweep", { x: 100, y: 0 }, 100)).toEqual(ring);
});

test("joining reversed Béziers spans only the 6.87 unit gap and preserves both tangents", () => {
  const scene = structuredClone(emptyScene);
  const width = 127.98175381397982, height = 182.62495222978373;
  for (const [id, x, reverse] of [["a", 682.8315084422791, false], ["b", 817.6842054416275, true]] as const) {
    editScene(scene, { type: "edit", payload: { type: "addObject", id, width, height, origin: { x, y: 647.4812490725478 },
      content: { kind: "path", tool: "pen", closed: false, nodes: [
        { x: +reverse, y: 1 }, { x: reverse ? 0.4798287890532843 : 0.5201712109467157, y: 1 },
        { x: +!reverse, y: 0.001094853363638316,
          handle: { x: (reverse ? -1 : 1) * 0.7070924391461408, y: 0.039423126615065335 } },
      ] } } });
  }
  for (const ids of [["a","b"],["b","a"]]) {
    const join = joinPaths(scene, ids)!;
    const nodes = join.content.nodes;
    expect(nodes.length).toBe(6);
    expect(nodes[3].straight).toBe(true);
    expect(Math.abs(nodes[3].x - nodes[2].x) * join.width).toBeCloseTo(6.870943, 5);
    expect(nodes[2].y).toBeCloseTo(nodes[3].y);
    expect(nodes[2].handle!.x).toBeCloseTo(nodes[3].handle!.x);
    expect(nodes[2].handle!.y).toBeCloseTo(-nodes[3].handle!.y);
    expect(pathData(nodes, false).match(/[MLC]/g)?.join("")).toBe("MLCLCL");
  }
});

test("bending a segment leaves its neighbors straight through reversal", () => {
  const straight = [0, 100, 200, 300].map(x => ({ x, y: 0 }));
  const drag = beginBend(straight, false, { x: 150, y: 0 });
  const bent = drag({ x: 150, y: 60 }, false);
  expect(pathData(bent, false)).toBe("M0 0L100 0C100 80 200 80 200 0L300 0");
  expect(pathData(reverseKnots(reverseKnots(bent)), false)).toBe(pathData(bent, false));
  expect(fitPath("pen", bent, false).height).toBeCloseTo(60);
});

test("ellipse paint follows rotated start knots and winding, then releases edited tangents", () => {
  const nodes = [
    { x: .75, y: .5, handle: { x: 0, y: .276142 } },
    { x: .5, y: 1, handle: { x: -.138071, y: 0 } },
    { x: .25, y: .5, handle: { x: 0, y: -.276142 } },
    { x: .5, y: 0, handle: { x: .138071, y: 0 } },
  ];
  for (const path of [nodes, reverseKnots(nodes), [...nodes.slice(1), nodes[0]]]) {
    expect(pathEllipse(path, 240, 80)).toEqual({ cx: 120, cy: 40, rx: 60, ry: 40 });
  }
  for (const edit of [{ move:true }, { straight:true }, { x:.751 },
    { incoming:{ x:0, y:-.276 } }, { handle:{ x:0, y:-.276142 } }]) {
    expect(pathEllipse([{ ...nodes[0], ...edit }, ...nodes.slice(1)])).toBeUndefined();
  }
  expect(pathEllipse([nodes[0], nodes[1], nodes[2], nodes[1]])).toBeUndefined();
});
