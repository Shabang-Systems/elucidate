import { expect, test } from "bun:test";
import { sameGradient } from "../src/api/gradient";
import { shadingPaint, type Shading } from "../src/api/media/pdf-gradient";

const identity = {
  a: 1, b: 0, c: 0, d: 1,
  transformPoint: ({ x, y }: DOMPointInit) => ({ x, y }),
  inverse() { return this; },
} as DOMMatrix;
const box = { x: 25, y: 0, width: 50, height: 100 };
const ramp: Shading[3] = [[0, "#000000"], [.5, "#808080"], [1, "#ffffff"]];

test("an axial fill samples clipped endpoints and respects reversed axes", () => {
  const source: Shading = ["RadialAxial", "axial", null, ramp, [0, 0], [100, 0], 0, 0];
  const paint = shadingPaint(source, box, identity)!;
  expect(paint.fill).toBe("#404040");
  expect(paint.gradient).toEqual({
    kind: "linear", angle: 0, scaled: true, color: "#c0c0c0", stops: [{ offset: .5, color: "#808080" }],
  });
  source[4] = [100, 0];
  source[5] = [0, 0];
  expect(shadingPaint(source, box, identity)?.gradient.angle).toBe(180);
});

test("an inward radial shading preserves its inner disk and relative radii", () => {
  const source: Shading = ["RadialAxial", "radial", null, ramp, [45, 75], [45, 75], 40, 10];
  const paint = shadingPaint(source, box, identity)!;
  expect(paint.fill).toBe("#ffffff");
  expect(paint.gradient.color).toBe("#000000");
  expect(paint.gradient.ellipse).toEqual([.4, .75, .8, .4]);
  expect(paint.gradient.stops?.map(stop => stop.offset)).toEqual([.25, .625]);
  expect(sameGradient(paint.gradient, structuredClone(paint.gradient))).toBe(true);
  expect(sameGradient(paint.gradient, { ...paint.gradient, ellipse: [.4, .75, .3, .4] })).toBe(false);
  expect(sameGradient(paint.gradient, { ...paint.gradient, stops: [] })).toBe(false);
  expect(ramp[0][0]).toBe(0);
  source[5] = [50, 75];
  expect(shadingPaint(source, box, identity)).toBeUndefined();
});
