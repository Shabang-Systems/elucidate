import { expect, test } from "bun:test";
import { fitPath, pathData, smoothSketch } from "../src/api/path";
import { arcData, dragArc, fullCircle } from "../src/api/arc";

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
