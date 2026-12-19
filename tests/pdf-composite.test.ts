import { expect, test } from "bun:test";
import { maskPixels } from "../vendor/pdfjs/soft-mask.mjs";
import { applyGraphics, groupGraphics, paintComposite } from "../src/api/media/pdf-graphics";
import type { Artwork, Graphics } from "../src/api/media/pdf";
import { blendsWithBackdrop, documentMasks, isolationRuns, sourceMask, type MaskLayer } from "../src/api/media/pdf-mask-layout";
import { blends, defaultFrame } from "../src/api/style";
import { pdfBatches } from "../src/player/pdf-batches";

test("PDF luminosity and transfer tables change alpha without changing the source", () => {
  const rgb = [255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0];
  const canvas = { getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(rgb) }) }) };
  const inverse = Uint8Array.from({ length: 256 }, (_, i) => 255 - i);
  for (const [mode, table, expected] of [
    ["Luminosity", null, [77, 150, 28]],
    ["Alpha", inverse, [0, 127, 255]],
    ["Luminosity", inverse, [178, 105, 227]],
  ]) {
    const { data } = maskPixels(canvas, 0, 0, 3, 1, mode, table);
    expect([data[3], data[7], data[11]]).toEqual(expected);
    expect([data[0], data[5], data[10]]).toEqual([255, 255, 255]);
  }
});

test("PDF group masks and blend modes survive an inner reset and stay scoped to their source page", () => {
  const box = { x: 0, y: 0, width: 40, height: 20 };
  const mask = { ...box, url: "alpha" };
  const outer = { mask, alpha: .6 } as unknown as Graphics;
  const masks = new Map<number, MaskLayer>();
  for (const blend of blends.slice(1)) {
    applyGraphics(outer, "BM", blend);
    const inner = groupGraphics(outer);
    applyGraphics(inner, "BM", "source-over");
    inner.mask = { ...mask, url: "luminosity" };
    const shape: Artwork = { ...box, opacity: .5, content: { kind: "rectangle" } };
    paintComposite(inner, shape, masks, 0);
    expect(shape.style?.blend).toBeUndefined();
    expect(blendsWithBackdrop(shape.style, masks.get(0))).toBe(true);
    const styled = { ...defaultFrame, blend };
    expect(blendsWithBackdrop(styled)).toBe(true);
    expect(blendsWithBackdrop(styled, { original: box, masks: [], isolation: [{ opacity: 1 }] })).toBe(false);
    expect(shape.opacity).toBe(.5);
    expect(outer.mask).toBe(mask);
    expect(masks.get(0)?.isolation).toEqual([{ blend, opacity: .6, mask }]);
    expect(masks.get(0)?.masks.map(m => m.url)).toEqual(["luminosity"]);
  }
  const pdf = "assets/group.pdf";
  const layer = { pdf, pdfPage: 2, pdfIndex: 0 };
  documentMasks.set(pdf, [new Map(), masks]);
  try {
    expect(sourceMask(layer)).toBe(masks.get(0));
    expect(sourceMask({ ...layer, pdfPage: 1 })).toBeUndefined();
    expect(sourceMask({ ...layer, pdfIndex: 1 })).toBeUndefined();
    expect(pdfBatches([{ ...box, kind: "slide", id: "s" },
      { ...box, ...layer, id: "r", kind: "object", content: { kind: "rectangle" } }],
      { width: 40, height: 20, items: [] })).toBeUndefined();
  } finally {
    documentMasks.delete(pdf);
  }
});

test("isolated PDF groups composite inside out, separating copies and intervening objects", () => {
  const pdf = "assets/isolated.pdf";
  const masks = new Map<number, MaskLayer>();
  const outer = groupGraphics({
    alpha: .5, blend: "multiply",
  } as unknown as Graphics, true);
  const inner = groupGraphics({ ...outer, blend: "darken" }, true);
  const layers = [outer, inner, inner, outer].map((state, pdfIndex) => {
    const item: Artwork = { x: 0, y: 0, width: 8, height: 8, content: { kind: "rectangle" } };
    paintComposite(state, item, masks, pdfIndex);
    expect(item.opacity).toBeUndefined();
    expect(item.style?.blend).toBeUndefined();
    return { id: String(pdfIndex), pdf, pdfIndex };
  });
  documentMasks.set(pdf, [masks]);
  try {
    const cache = new Map();
    expect(isolationRuns(layers, cache)).toEqual([
      { start: 1, end: 3, group: { blend: "darken", opacity: 1 } },
      { start: 0, end: 4, group: { blend: "multiply", opacity: .5 } },
    ]);
    expect(isolationRuns([...layers, { ...layers[0], groups: ["copy"] }], cache)).toHaveLength(3);
    expect(isolationRuns([layers[0], { id: "other" }, layers[3]], cache)).toHaveLength(2);
    expect(isolationRuns(layers, new Map(layers.map(item => [item.id, null])))).toEqual([]);
  } finally {
    documentMasks.delete(pdf);
  }
});

test("knockout forms keep one replacement boundary across nested fills and strokes", () => {
  const pdf = "assets/knockout.pdf";
  const masks = new Map<number, MaskLayer>();
  const base = { alpha: 1 } as unknown as Graphics;
  for (const isolated of [false, true]) {
    const outer = groupGraphics(base, isolated, true);
    const form = groupGraphics({ ...outer, alpha: 0, blend: "multiply" });
    const layers = [outer, form, form].map((state, pdfIndex) => {
      const item: Artwork = { x: 0, y: 0, width: 10, height: 10, content: { kind: "rectangle" } };
      paintComposite(state, item, masks, pdfIndex);
      expect(item.opacity).toBeUndefined();
      return { id: String(pdfIndex), pdf, pdfIndex };
    });
    documentMasks.set(pdf, [masks]);
    try {
      expect(isolationRuns(layers, new Map())).toEqual([
        { start: 1, end: 3, group: { blend: "multiply", opacity: 0 } },
        { start: 0, end: 3, group: { blend: undefined, opacity: 1, knockout: isolated ? "isolated" : "backdrop" } },
      ]);
    } finally {
      documentMasks.delete(pdf);
    }
  }
});

test("an overlapping form shares one compositing pass and leaves ordinary forms unwrapped", () => {
  const base = { alpha: 1 } as Graphics;
  const box = { x: 0, y: 0, width: 40, height: 20 };
  const mask = { ...box, url: "alpha" };
  expect(groupGraphics(base).isolation).toBeUndefined();
  for (const effect of [{ alpha: .5 }, { blend: "multiply" as const }, { mask }]) {
    const state = groupGraphics({ ...base, ...effect });
    const masks = new Map<number, MaskLayer>();
    for (const x of [0, 20]) {
      const item: Artwork = { ...box, x, content: { kind: "rectangle" } };
      paintComposite(state, item, masks, masks.size);
      expect(item.style?.blend).toBeUndefined();
      expect(item.opacity).toBeUndefined();
    }
    const first = masks.get(0)?.isolation?.[0];
    expect(first).toBeDefined();
    expect(masks.get(1)?.isolation?.[0]).toBe(first);
    expect(masks.get(1)?.masks).toHaveLength(0);
  }
});
