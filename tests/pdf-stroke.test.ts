import { expect, test } from "bun:test";
import { OPS } from "../vendor/pdfjs/pdf.min.mjs";
import { paintPath } from "../src/api/media/pdf-path";
import init from "../vendor/pathkit/pathkit.mjs";
import { clipPolygon, convexClip } from "../src/api/media/pdf-clip";
import { strokeOutline } from "../src/api/media/pdf-stroke";
import type { Graphics } from "../src/api/media/pdf";
import { contours } from "../src/api/path";

const kit = await init({
  wasmBinary: await Bun.file(new URL("../vendor/pathkit/pathkit.wasm", import.meta.url)).bytes(),
});
const box = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }];
const mask = convexClip(box, true)!;
const state = {
  transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; } },
  width: 4, cap: 0, join: 0, miter: 10, clips: [mask],
} as Graphics;

test("a stroke keeps its centerline only when the whole width clears the clip", async () => {
  const line = [{ x: 3, y: 3 }, { x: 17, y: 3 }];
  expect(clipPolygon(line, mask, 2)).toBe(line);
  expect(clipPolygon(line, mask, 4)).toBeUndefined();
  const edge = await strokeOutline("M-3 -1L25 -1", state, kit);
  expect(edge).toHaveLength(4);
  for (const [i, x] of edge.map(p => p.x).sort((a, b) => a - b).entries())
    expect(x).toBeCloseTo([0, 0, 20, 20][i], 8);
  for (const [i, y] of edge.map(p => p.y).sort((a, b) => a - b).entries())
    expect(y).toBeCloseTo([0, 0, 1, 1][i], 8);
  expect(await strokeOutline("M-3 -4L25 -4", state, kit)).toHaveLength(0);
});

test("stroke width and dash phase follow the PDF user transform before clipping", async () => {
  const transform = { ...state.transform, a: 2, inverse: () => ({ ...state.transform, a: .5 }) } as DOMMatrix;
  const vertical = await strokeOutline("M10 -5L10 25", { ...state, transform }, kit);
  expect(vertical.map(p => p.x).sort((a, b) => a - b)).toEqual([6, 6, 14, 14]);
  const dashed = await strokeOutline("M0 10L20 10", { ...state, transform, dash: [[3, 2], 1] }, kit);
  const spans = contours(dashed).map(part => {
    const xs = part.map(p => p.x);
    return [Math.min(...xs), Math.max(...xs)];
  });
  expect(spans.sort((a, b) => a[0] - b[0])).toEqual([[0, 4], [8, 14], [18, 20]]);
});

test("compound dashes repeat with phase on every subpath, doubling odd patterns", async () => {
  for (const pattern of [[3, 2, 1], [3, 2, 1, 3, 2, 1]]) {
    const nodes = await strokeOutline("M0 5L20 5M0 15L20 15", {
      ...state, clips: undefined, dash: [pattern, 1],
    }, kit);
    for (const y of [5, 15]) {
      const spans = contours(nodes).filter(part => Math.abs(part[0].y - y) <= 2).map(part => {
        const xs = part.map(p => p.x);
        return [Math.min(...xs), Math.max(...xs)];
      });
      expect(spans.sort((a, b) => a[0] - b[0])).toEqual([
        [0, 2], [4, 5], [8, 10], [11, 14], [16, 17],
      ]);
    }
  }
});

test("only open strokes receive editable endpoint caps in a mixed PDF path", async () => {
  const items: Parameters<typeof paintPath>[0] = [];
  await paintPath(items, [
    { nodes: box.slice(0, 2), closed: false },
    { nodes: box, closed: true, rectangle: "aligned" },
    { nodes: box, closed: true },
  ], { ...state, clips: undefined, cap: 2 }, OPS.stroke);
  expect(items.map(item => item.style?.startCap)).toEqual(["square", undefined, undefined]);
  expect(items.map(item => item.style?.endCap)).toEqual(["square", undefined, undefined]);
});

test("mixed translucent contours preserve the open end and composite only once", async () => {
  const items: Parameters<typeof paintPath>[0] = [];
  await paintPath(items, [
    { nodes: box, closed: true, rectangle: "aligned" },
    { nodes: [{x:10,y:-8}, {x:10,y:10}], closed: false },
  ], { ...state, clips: undefined, stroke: "#445566", strokeAlpha: .5, cap: 2 }, OPS.stroke, kit);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    x:-2, y:-10, width:24, height:32, opacity:.5,
    style:{fill:"#445566", strokeWidth:0}, content:{kind:"path", closed:true},
  });
});

test("unequal PDF axes expand solid strokes before transforming the ink", async () => {
  const transform = { ...state.transform, a: 2, inverse: () => ({ ...state.transform, a: .5 }) } as DOMMatrix;
  for (const clips of [undefined, [mask]]) {
    const items: Parameters<typeof paintPath>[0] = [];
    const paint = { ...state, width: 2, stroke: "#123456", strokeAlpha: .7, transform, clips };
    for (const nodes of [[{x:10,y:6},{x:10,y:14}], [{x:6,y:10},{x:14,y:10}]])
      await paintPath(items, [{ nodes, closed:false }], paint, OPS.stroke, kit);
    expect(items.map(({width,height}) => [width,height])).toEqual([[4,8],[8,2]]);
    for (const item of items) expect(item).toMatchObject({
      content:{kind:"path",closed:true}, opacity:.7, style:{fill:"#123456",strokeWidth:0},
    });
  }
});

test("a rotation or reflection keeps a uniform solid stroke editable by its endpoints", async () => {
  for (const c of [-2,2]) {
    const items: Parameters<typeof paintPath>[0] = [];
    const transform = { ...state.transform, a:0, b:2, c, d:0 } as DOMMatrix;
    await paintPath(items, [{nodes:box.slice(0,2),closed:false}], {...state,clips:undefined,transform}, OPS.stroke);
    expect(items[0]).toMatchObject({content:{kind:"path",closed:false},style:{strokeWidth:8}});
  }
});

test("a PDF gradient stroke keeps its own ramp and opacity beside a solid fill", async () => {
  const items: Parameters<typeof paintPath>[0] = [];
  const transform = { ...state.transform, transformPoint: (p: DOMPointInit) => p } as DOMMatrix;
  const paint: Graphics = {
    ...state, clips:undefined, transform, fill:"#00ff00", alpha:.8, strokeAlpha:.4,
    strokePattern:{transform,shading:["RadialAxial","axial",null,[[0,"#ff0000"],[1,"#0000ff"]],[-2,0],[22,0],0,0]},
  };
  await paintPath(items, [{nodes:box,closed:true}], paint, OPS.fillStroke, kit);
  expect(items).toHaveLength(2);
  expect(items[0]).toMatchObject({opacity:.8,style:{fill:"#00ff00",strokeWidth:0}});
  expect(items[1]).toMatchObject({opacity:.4,style:{fill:"#ff0000",gradient:{kind:"linear",color:"#0000ff"}}});
});

test("hairlines keep a single page unit across transforms and dash clipping", async () => {
  const transform = { ...state.transform, a: 8, inverse: () => ({ ...state.transform, a: .125 }) } as DOMMatrix;
  const paint = { ...state, transform, width: 0, stroke: "#112233", strokeAlpha: 1 };
  for (const dash of [undefined, [[1, 1], 0] as [number[], number]]) {
    const items: Parameters<typeof paintPath>[0] = [];
    await paintPath(items, [{ nodes: [{ x: 4, y: 10 }, { x: 16, y: 10 }], closed: false }], { ...paint, dash }, OPS.stroke, kit);
    if (dash) {
      expect(items[0]).toMatchObject({ y: 9.5, width: 8, height: 1, style: { strokeWidth: 0 } });
    } else {
      expect(items[0]).toMatchObject({ content: { tool: "line" }, style: { strokeWidth: 1 } });
    }
  }
});
