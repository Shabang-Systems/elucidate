import { expect, test } from "bun:test";
import { OPS } from "../vendor/pdfjs/pdf.min.mjs";
import type { Artwork, Graphics } from "../src/api/media/pdf";
import { appendPath, paintPath } from "../src/api/media/pdf-path";
import { contours, pathData, transformKnot } from "../src/api/path";

test("a PDF nonzero fill preserves interior contours without drawing a bridge", async () => {
  const items: Artwork[] = [];
  const state = { transform: {a:1,b:0,c:0,d:1}, fill:"#111111", alpha:1 } as Graphics;
  const outer = [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}];
  const inner = [{x:2,y:2},{x:2,y:8},{x:8,y:8},{x:8,y:2}];
  await paintPath(items, [outer,inner].map(nodes => ({nodes,closed:true})), state, OPS.fill);
  expect(items).toHaveLength(1);
  const { content } = items[0];
  if (content.kind !== "path") throw new Error("expected a compound path");
  expect(pathData(content.nodes,content.closed,10,10)).toBe("M0 0L10 0L10 10L0 10ZM2 2L2 8L8 8L8 2Z");
});

import { clipPolygon, convexClip } from "../src/api/media/pdf-clip";

test("convex PDF clips retain the same area after reflection and an explicit closing point", () => {
  const outline = [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}];
  const mask = [{x:1,y:1},{x:9,y:1},{x:6,y:8},{x:4,y:8}];
  for (const points of [mask, [...mask, mask[0]].reverse()]) {
    const clip = convexClip(points,false)!;
    const result = clipPolygon(outline,clip);
    expect(result).toHaveLength(4);
    for (const p of mask) expect(result.some(n => Math.hypot(n.x-p.x,n.y-p.y) < 1e-8)).toBe(true);
    expect(clipPolygon(mask,clip)).toBe(mask);
    expect(clipPolygon(outline.map(p => ({...p,x:p.x+30})),clip)).toHaveLength(0);
  }
  expect(convexClip([...mask,{x:5,y:3}],false)).toBeUndefined();
});

import { intersectFill } from "../src/api/media/pdf-intersection";

test("curved clips keep cubic controls and intersect nested masks in order", () => {
  const box = [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}];
  const lens = [
    {x:1,y:5,handle:{x:0,y:-4},incoming:{x:0,y:4}},
    {x:9,y:5,handle:{x:0,y:4},incoming:{x:0,y:-4}},
  ];
  const mask = {contours:[lens],evenOdd:false};
  const whole = convexClip(box,true)!;
  expect(clipPolygon(lens, whole)).toBe(lens);
  const full = intersectFill([box], false, [mask]);
  expect(full.length).toBeGreaterThanOrEqual(3);
  expect(full.filter(n => n.handle)).toHaveLength(2);
  const half = convexClip(box.map(n => ({...n,x:n.x/2})),true)!;
  expect(clipPolygon(lens, half)).toBeUndefined();
  for (const clips of [[mask,half],[half,mask]]) {
    const knots = intersectFill([box],false,clips);
    expect(knots.some(n => n.handle)).toBe(true);
    expect(Math.max(...knots.map(n => n.x))).toBeCloseTo(5);
    expect(Math.min(...knots.map(n => n.x))).toBeCloseTo(1);
  }
});

test("even-odd clipping cuts holes in same-direction contours", () => {
  const box = [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}];
  const inset = box.map(n => ({x:2+n.x*.6,y:2+n.y*.6}));
  const paths = [box,inset];
  for (const nodes of [intersectFill(paths,true,[]),intersectFill([box],false,[{contours:paths,evenOdd:true}])]) {
    const areas = contours(nodes).map(loop => loop.reduce((sum,a,i) => {
      const b = loop[(i+1)%loop.length];
      return sum + (a.x*b.y - a.y*b.x)/2;
    },0));
    expect(areas).toHaveLength(2);
    expect(Math.abs(areas[0]+areas[1])).toBeCloseTo(64);
  }
});

test("one self-crossing PDF contour can leave an even-odd hole without breaking the stroke", async () => {
  const state = { transform:{a:1,b:0,c:0,d:1}, fill:"#336699", stroke:"#111111",
    width:2, alpha:1, strokeAlpha:1 } as Graphics;
  const nodes = [{x:50,y:5},{x:77,y:90},{x:5,y:35},{x:95,y:35},{x:23,y:90}];
  for (const op of [OPS.eoFill, OPS.eoFillStroke, OPS.closeEOFillStroke, OPS.fill]) {
    const items: Artwork[] = [];
    await paintPath(items,[{nodes,closed:op !== OPS.closeEOFillStroke}],state,op);
    const fill = items[0].content;
    if (fill.kind !== "path") throw Error("Expected an editable star");
    expect(contours(fill.nodes).map(loop=>loop.length)).toEqual(op === OPS.fill ? [5] : [3,3,3,3,3]);
    if (op === OPS.eoFillStroke || op === OPS.closeEOFillStroke) {
      expect(items[1]).toMatchObject({style:{fill:"#00000000",strokeWidth:2},content:{kind:"path",closed:true}});
      if (items[1].content.kind === "path") expect(items[1].content.nodes).toHaveLength(5);
    } else expect(items).toHaveLength(1);
  }
});

test("continuing a closed PDF path starts a fresh contour at the first point", () => {
  const paths: Parameters<typeof appendPath>[0] = [];
  const identity = { transformPoint: (point: DOMPointInit) => point } as DOMMatrix;
  appendPath(paths, identity, [OPS.rectangle, OPS.lineTo], [20, 30, 40, 50, 20, 10]);
  expect(paths[0]).toMatchObject({ rectangle: "aligned", closed: true });
  expect(paths[0].nodes).toHaveLength(4);
  expect(pathData(paths[1].nodes, false)).toBe("M20 30L20 10");
  appendPath(paths, identity, [OPS.moveTo, OPS.lineTo, OPS.lineTo, OPS.curveTo, OPS.closePath],
    [0,0, 5,0, 5,5, 4,5, 0,2, 0,0]);
  appendPath(paths, identity, [OPS.curveTo2], [6, 9, 10, 13]);
  expect(pathData(paths[2].nodes, true)).toBe("M0 0L5 0L5 5C4 5 0 2 0 0Z");
  expect(pathData(paths[3].nodes, false)).toBe("M0 0C0 0 6 9 10 13");
});

test("crossing strokes in one transparent paint share opacity and stay open", async () => {
  const state = { transform: {a:1,b:0,c:0,d:1}, stroke:"#445566", cap:0,
    width:4, strokeAlpha:0.5 } as Graphics;
  const lines = [[{x:0,y:5},{x:10,y:5}], [{x:5,y:0},{x:5,y:10}]];
  const items: Artwork[] = [];
  await paintPath(items, lines.map(nodes => ({ nodes, closed:false })), state, OPS.stroke);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({opacity:0.5,style:{strokeWidth:4,stroke:"#445566"}});
  const { content } = items[0];
  if (content.kind !== "path") throw new Error("expected an editable stroke");
  expect(pathData(content.nodes, content.closed, 10, 10)).toBe("M0 5L10 5M5 0L5 10");
});

test("a closing cubic returns its incoming tangent to the first anchor", () => {
  const paths: Parameters<typeof appendPath>[0] = [];
  const identity = { transformPoint: (point: DOMPointInit) => point } as DOMMatrix;
  appendPath(paths, identity, [OPS.moveTo, OPS.lineTo, OPS.lineTo, OPS.curveTo, OPS.closePath],
    [0,0, 5,0, 5,5, 4,5, 0,2, 0,0]);
  expect(paths[0].nodes).toHaveLength(3);
  expect(pathData(paths[0].nodes,true)).toBe("M0 0L5 0L5 5C4 5 0 2 0 0Z");
});

test("a transparent PDF fill does not erase a visible outline when editing", async () => {
  const items: Artwork[] = [];
  const state = { transform: {a:1,b:0,c:0,d:1}, fill:"#112233", stroke:"#445566",
    width:3, alpha:0, strokeAlpha:.5 } as Graphics;
  const nodes = [{x:0,y:0},{x:10,y:0},{x:10,y:10}];
  await paintPath(items,[{nodes,closed:true}],state,OPS.fillStroke);
  expect(items[0]).toMatchObject({opacity:1,style:{fill:"#11223300",stroke:"#44556680",strokeWidth:3}});
});

test("a solid PDF stencil paints a transformed rectangle in the current fill", async () => {
  const items: Artwork[] = [];
  const transform = {
    a: 20, b: 0, c: 0, d: -10,
    transformPoint: ({ x, y }: { x: number; y: number }) => ({ x: 5 + 20 * x, y: 12 - 10 * y }),
  };
  const state = { transform, fill: "#112233", alpha: 0.7 } as Graphics;
  await paintPath(items, [], state, OPS.paintSolidColorImageMask);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    x: 5, y: 2, width: 20, height: 10, opacity: 0.7,
    content: { kind: "rectangle" }, style: { fill: "#112233" },
  });
});

test("translated glyph clips keep their counters and transform tangent vectors without translation", () => {
  const mask = [];
  for (const offset of [20, 50]) {
    const nodes = intersectFill("M0 0C0 1 1 1 1 0ZM0.4 0.2L0.6 0.2L0.5 0.4Z", false, []);
    const matrix = {
      transformPoint: ({ x, y, w = 1 }: DOMPointInit) => ({ x: 10 * x! + offset * w, y: 30 * w - 20 * y! }),
    } as DOMMatrixReadOnly;
    for (const node of nodes) transformKnot(node, matrix);
    expect(nodes[0].handle).toEqual({ x: 0, y: -20 });
    mask.push(...contours(nodes));
  }
  const result = intersectFill("M0 0H100V100H0Z", false, [{ contours: mask, evenOdd: false }]);
  expect(contours(result)).toHaveLength(4);
  expect(Math.min(...result.map(n => n.x))).toBe(20);
  expect(Math.max(...result.map(n => n.x))).toBe(60);
});

import { stencilPath } from "../src/api/media/pdf-stencil";

test("one-bit PDF stencils ignore row padding and reuse merged spans under rotation", () => {
  const mask = {width: 4, height: 2, data: new Uint8Array([0x90, 0x9f])};
  const matrix = {a: 8, b: 0, c: 0, d: 6, e: 1, f: 2} as DOMMatrix;
  expect(stencilPath(mask, matrix)).toBe("M3 8l4 0l0 -6l-4 0Z");
  const rotated = {a: 0, b: 8, c: -6, d: 0, e: 1, f: 2} as DOMMatrix;
  expect(stencilPath(mask, rotated)).toBe("M-5 4l0 4l6 0l0 -4Z");
  expect(stencilPath({...mask, interpolate: true}, matrix)).toBeUndefined();
  expect(stencilPath({...mask, width: 65536}, matrix)).toBeUndefined();
  expect(stencilPath({...mask, data: new Uint8Array([255,255])}, matrix)).toBe("");
});

test("a PDF fill closes the interior without stroking the gap between endpoints", async () => {
  const state = { transform: {a:1,b:0,c:0,d:1}, fill:"#112233", stroke:"#445566",
    width:3, alpha:.8, strokeAlpha:.5, cap:2, join:1 } as Graphics;
  const triangle = [{x:0,y:0},{x:10,y:0},{x:10,y:10}];
  const items: Artwork[] = [];
  await paintPath(items,[{nodes:triangle,closed:false}],state,OPS.fillStroke);
  expect(items).toHaveLength(2);
  expect(items[0]).toMatchObject({opacity:.8,content:{closed:true},style:{fill:"#112233",strokeWidth:0}});
  expect(items[1]).toMatchObject({opacity:.5,content:{closed:false},style:{stroke:"#445566",strokeWidth:3,endCap:"square"}});
  const compound: Artwork[] = [];
  const other = triangle.map(p => ({...p,x:p.x+20}));
  await paintPath(compound,[triangle,other].map(nodes=>({nodes,closed:false})),state,OPS.closeFillStroke);
  expect(compound.map(item=>item.content.kind === "path" && item.content.closed)).toEqual([true,false,true]);
  expect(compound[0].content.kind === "path" && contours(compound[0].content.nodes)).toHaveLength(2);
});

test("a single cubic encloses an editable PDF fill against its closing chord", async () => {
  const state = { transform: {a:1,b:0,c:0,d:1}, fill:"#112233", alpha:1 } as Graphics;
  const nodes = [{x:0,y:0,handle:{x:0,y:8},incoming:{x:0,y:0}},{x:10,y:0,incoming:{x:0,y:8}}];
  const items: Artwork[] = [];
  await paintPath(items,[{nodes,closed:false}],state,OPS.fill);
  expect(items[0]).toMatchObject({width:10,height:6,content:{kind:"path",closed:true}});
  expect(nodes).toHaveLength(2);
});

test("solid PDF strokes keep centerline anchors, join and miter ratio", async () => {
  const nodes = [{x:0,y:20},{x:5,y:0},{x:10,y:20}];
  for (const [join, strokeJoin] of ["miter", "round", "bevel"].entries()) {
    const items: Artwork[] = [];
    const state = { transform: {a:1,b:0,c:0,d:1}, stroke:"#445566", width:3,
      strokeAlpha:1, cap:0, join, miter:2.5 } as Graphics;
    await paintPath(items, [{ nodes, closed:false }], state, OPS.stroke);
    expect(items).toHaveLength(1);
    expect(items[0].style).toMatchObject({ strokeJoin, miterLimit:2.5, strokeWidth:3 });
    const { content } = items[0];
    expect(content.kind === "path" && content.nodes.length).toBe(3);
  }
});
