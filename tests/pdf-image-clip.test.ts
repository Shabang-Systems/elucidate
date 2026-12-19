import { expect, test } from "bun:test";
import { convexClip } from "../src/api/media/pdf-clip";
import { paintComposite } from "../src/api/media/pdf-graphics";
import type { Artwork, Graphics } from "../src/api/media/pdf";
import { documentMasks, sourceMask, type MaskLayer } from "../src/api/media/pdf-mask-layout";
import { clipGeometry, clipPixels, imageClip } from "../src/api/media/pdf-image-clip";

const box = [{ x: 0,y: 0 }, { x: 8,y: 0 }, { x: 8,y: 8 }, { x: 0,y: 8 }];
const rect = convexClip(box, true)!;
const inverse = {
  a: .125, b: 0, c: 0, d: -.125, e: .25, f: .875,
  transformPoint({ x, y }: { x: number; y: number }) {
    return { x: this.a * x + this.e, y: this.d * y + this.f };
  },
} as DOMMatrix;

test("image masks retain top-left rectangular crops and reject disjoint placements", () => {
  const diamond = convexClip([{x:4,y:0},{x:8,y:4},{x:4,y:8},{x:0,y:4}], true)!;
  const triangle = convexClip(box.slice(0, 3), false)!;
  const clip = imageClip(inverse, [diamond, rect, triangle]);
  expect(clip?.edges).toEqual([.25,.125,0,0]);
  expect(clip?.masks).toEqual([diamond, triangle]);
  const outside = convexClip(box.map(p => ({...p, x:p.x+12})), true)!;
  expect(imageClip(inverse, [diamond, rect, outside])).toBeUndefined();
});

test("repeated pictures keep separate vector clips alongside their transparency mask", () => {
  const bounds = { x:0, y:0, width:8, height:8 };
  const content = { kind:"image", src:"assets/shared.png" } as const;
  const state = { mask:{ ...bounds, url:"alpha" } } as Graphics;
  const hole = [{ x:2,y:2 }, { x:6,y:2 }, { x:6,y:6 }, { x:2,y:6 }];
  const clips = [{ contours:[box,hole], evenOdd:true }, convexClip(box.slice(0,3), false)!];
  const masks = new Map<number, MaskLayer>();
  const image: Artwork = { ...bounds, content, clipMasks:clips.map(c => ({ ...bounds, ...clipGeometry(c) })) };
  paintComposite(state, image, masks, 0);
  paintComposite(state, { ...bounds, content }, masks, 1);
  expect(image.clipMasks).toBeUndefined();
  expect(masks.get(0)?.masks).toEqual([
    state.mask,
    { ...bounds, path:"M0 0L8 0L8 8L0 8ZM2 2L6 2L6 6L2 6Z", evenOdd:true },
    { ...bounds, path:"M0 0L8 0L8 8Z", evenOdd:false },
  ]);
  expect(masks.get(1)?.masks).toEqual([state.mask]);
});

test("each compound PDF mask is a single canvas clip with its own fill rule", () => {
  const calls: unknown[] = [];
  const ctx = {
    canvas: {width:256, height:128},
    setTransform: (...args: number[]) => calls.push(args),
    transform: (...args: number[]) => calls.push(args),
    clip: (path: {data:string}, rule: string) => calls.push([path.data, rule]),
    resetTransform: () => calls.push("reset"),
  } as unknown as CanvasRenderingContext2D;
  const original = globalThis.Path2D;
  try {
    globalThis.Path2D = class { constructor(readonly data: string) {} } as unknown as typeof Path2D;
    const lens = [{x:1,y:4,handle:{x:0,y:-2},incoming:{x:0,y:2}},
      {x:7,y:4,handle:{x:0,y:2},incoming:{x:0,y:-2}}];
    clipPixels(ctx, inverse, [{ contours:[box,lens], evenOdd:true }, rect]);
    expect(calls).toEqual([
      [256,0,0,-128,0,128], [.125,0,0,-.125,.25,.875],
      ["M0 0L8 0L8 8L0 8ZM1 4C1 2 7 2 7 4C7 6 1 6 1 4Z","evenodd"],
      ["M0 0L8 0L8 8L0 8Z","nonzero"], "reset",
    ]);
  } finally {
    if (original) globalThis.Path2D = original;
    else Reflect.deleteProperty(globalThis, "Path2D");
  }
});

import { paintImage, type ImageSources } from "../src/api/media/pdf-image";
import { OPS, type Page } from "../vendor/pdfjs/pdf.min.mjs";

test("independent PDF paints reuse a bitmap without sharing the placement or page-local name", async () => {
  const matrix = globalThis.DOMMatrix, doc = globalThis.document;
  let draws = 0;
  try {
    globalThis.DOMMatrix = class {} as unknown as typeof DOMMatrix;
    globalThis.document = { createElement: () => ({
      getContext: () => ({ drawImage() { draws++; } }),
      toBlob: (done: BlobCallback) => done(new Blob(["png"], { type:"image/png" })),
    }) } as unknown as Document;
    const sources: ImageSources = new WeakMap();
    const items: Artwork[] = [];
    const image = { width:8, height:8, bitmap:{} };
    for (const [index, bitmap] of [image, image, { ...image }].entries()) {
      const page = { objs: { get: (_: string, done: (value: unknown) => void) => done(bitmap) } } as unknown as Page;
      const transform = {
        is2D:true, a:8, b:0, c:0, d:-8,
        multiply() { return this; }, inverse: () => inverse,
        transformPoint: () => ({ x:4 + index * 10, y:4 }),
      };
      const state = { transform, clips:index === 1 ? [rect] : [] } as unknown as Graphics;
      await paintImage(page, items, state, OPS.paintImageXObject, ["local"], true, sources);
    }
    const paths = items.map(item => item.content.kind === "image" && item.content.src);
    expect(draws).toBe(2);
    expect(paths[0]).toBe(paths[1]);
    expect(paths[2]).not.toBe(paths[0]);
    expect(items.map(item => item.x)).toEqual([0,11,20]);
    expect(items[1].content).toMatchObject({ crop:[.25,.125,0,0] });
  } finally {
    if (matrix) globalThis.DOMMatrix = matrix;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
    if (doc) globalThis.document = doc;
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("image crops recognize reversed winding, split edges and rotated source coordinates", () => {
  const points = [...box.slice(0, 2), { x:8, y:3 }, ...box.slice(2), box[0]];
  const rotated = { transformPoint: ({x,y}: {x:number;y:number}) => ({x:y/16,y:1-x/16}) } as DOMMatrix;
  for (const path of [points, [...points].reverse()]) {
    const clip = convexClip(path, false)!;
    expect(imageClip(rotated, [clip])).toMatchObject({edges:[0,0,.5,.5], masks:[]});
    expect(imageClip(rotated, [clip], false)?.masks).toEqual([clip]);
  }
  const trapezoid = convexClip([...box.slice(0,3), {x:2,y:8}], false)!;
  expect(imageClip(rotated, [trapezoid])?.masks).toEqual([trapezoid]);
});

test("resetting a path crop keeps soft masks and older placements retain the original outline", () => {
  const pdf = "assets/crop.pdf";
  const original = { x:0, y:0, width:8, height:8 };
  const outline = { ...original, ...clipGeometry(rect) };
  const soft = { ...original, url:"alpha" };
  const item: Artwork = { ...original, width:4, content:{kind:"image",src:"assets/crop.png",pathCrop:true},
    beforeCrop: { original, masks:[outline] } };
  const masks = new Map<number, MaskLayer>();
  paintComposite({mask:soft} as Graphics, item, masks, 0);
  documentMasks.set(pdf, [masks]);
  try {
    expect(item.beforeCrop).toBeUndefined();
    expect(sourceMask({pdf, pdfIndex:0, content:item.content})).toMatchObject({original:{width:4}, masks:[soft]});
    expect(sourceMask({pdf, pdfIndex:0, content:{kind:"image"}})).toMatchObject({original, masks:[soft,outline]});
  } finally {
    documentMasks.delete(pdf);
  }
});
