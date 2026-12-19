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
  const shifted = shadingPaint(source, box, identity)!;
  expect(shifted.gradient.focus).toEqual([1/6, 0]);
  expect(shifted.gradient.ellipse).toEqual(paint.gradient.ellipse);
  expect(sameGradient(paint.gradient, shifted.gradient)).toBe(false);
  source[5] = [80, 75];
  expect(shadingPaint(source, box, identity)).toBeUndefined();
});

test("a reflected PDF gradient keeps its focus relative to the outer ellipse", () => {
  const source: Shading = ["RadialAxial", "radial", null, ramp, [15, 12], [20, 10], 2, 12];
  const transform = { ...identity, a:-2, d:3,
    transformPoint: ({x,y}: DOMPoint) => ({x:100-2*x,y:3*y}) } as DOMMatrix;
  const paint = shadingPaint(source, box, transform)!;
  expect(paint.gradient.focus?.[0]).toBeCloseTo(.5);
  expect(paint.gradient.focus?.[1]).toBeCloseTo(.2);
  expect(paint.gradient.ellipse).toEqual([.7,.3,.48,.36]);
  expect(paint.gradient.stops?.[0].offset).toBeCloseTo(2/12);
});

import { OPS } from "../vendor/pdfjs/pdf.min.mjs";
import { paintPath } from "../src/api/media/pdf-path";
import type { Artwork, Graphics } from "../src/api/media/pdf";

test("one PDF shading pattern keeps a shared origin across separately editable shapes", async () => {
  const shading: Shading = ["RadialAxial", "axial", null, ramp, [0,0], [100,0], 0, 0];
  const state = { transform:identity, fill:"#000000", alpha:.6,
    fillPattern:{shading,transform:identity} } as Graphics;
  const items: Artwork[] = [];
  for (const x of [0,50]) {
    const nodes = [{x,y:0},{x:x+50,y:0},{x:x+50,y:40},{x,y:40}];
    await paintPath(items,[{nodes,closed:true,rectangle:"aligned"}],state,OPS.fill);
  }
  expect(items.map(item => [item.style?.fill,item.style?.gradient?.color,item.opacity]))
    .toEqual([["#000000","#808080",.6],["#808080","#ffffff",.6]]);
});

test("the shading bounds clip a patterned path before its gradient is fitted", async () => {
  const shading: Shading = ["RadialAxial","axial",[25,0,75,50],ramp,[0,0],[100,0],0,0];
  const state = { transform:identity, fill:"#000000", alpha:1,
    fillPattern:{shading,transform:identity} } as Graphics;
  const items: Artwork[] = [];
  const nodes = [{x:0,y:0},{x:100,y:0},{x:100,y:40},{x:0,y:40}];
  await paintPath(items,[{nodes,closed:true}],state,OPS.fill);
  expect(items[0]).toMatchObject({x:25,width:50,style:{fill:"#404040",gradient:{color:"#c0c0c0"}}});
});
