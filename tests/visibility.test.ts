import { expect, test } from "bun:test";
import type { Item } from "../src/components/scene";
import { indexArtwork, visibleArtwork } from "../src/views/Editor/visibility";

const view = { x: 0, y: 0, width: 100, height: 100 };
const page: Item = { ...view, id: "page", kind: "slide", x: 500 };
const art: Item = { ...page, id: "art", kind: "object", parent: page.id };
const near: Item = { ...page, id: "near", x: 110 };

test("overscan and window changes preserve scene order and complete pages", () => {
  const items = [page, near, art];
  const index = indexArtwork(items);
  expect(visibleArtwork(index, view, []).items).toEqual([]);
  expect(visibleArtwork(index, view, [], undefined, 12).items).toEqual([near]);
  expect(visibleArtwork(index, { ...view, width: 510 }, []).items).toBe(items);
  expect(visibleArtwork(index, view, [art.id]).items).toEqual([page, art]);
  expect(visibleArtwork(index, view, [], new Set([page.id])).items).toEqual([page, art]);
});

test("rotated overflow and loose PDF groups retain their siblings", () => {
  const rotated = { ...art, x: 120, width: 5, rotation: 90 };
  const slide = [page, near, rotated];
  expect(visibleArtwork(indexArtwork(slide), view, []).items).toEqual([page, rotated]);
  const pdf = [art, { ...rotated, id: "end" }].map((item, pdfIndex) =>
    ({ ...item, parent: null, groups: ["group"], pdf: "page.pdf", pdfIndex }));
  expect(visibleArtwork(indexArtwork(pdf), view, []).items).toBe(pdf);
});

test("central, selected and moving slides receive full detail", () => {
  const index = indexArtwork([page, near, art]);
  const overview = { ...view, width: 1000 };
  expect([...visibleArtwork(index, overview, []).peripheral]).toEqual([near.id]);
  expect(visibleArtwork(index, overview, [near.id]).peripheral.size).toBe(0);
  expect(visibleArtwork(index, overview, [], new Set([near.id])).peripheral.size).toBe(0);
});

test("only crowded overviews simplify slides, preserving active artwork", () => {
  const slides = Array.from({length:12}, (_,i) => ({...page, id:String(i), x:i*100}));
  const index = indexArtwork(slides);
  expect(visibleArtwork(index, view, [], undefined, 1600).compact.size).toBe(0);
  const visible = visibleArtwork(index, {...view,width:1200}, ["3"], new Set(["7"]));
  expect(visible.compact.size).toBe(10);
  expect(visible.compact.has("3")).toBe(false);
  expect(visible.compact.has("7")).toBe(false);
});

test("tiny slides request snapshots until selected, moving or zoomed in", () => {
  const items = [page, art];
  const index = indexArtwork(items);
  const tiny = visibleArtwork(index, page, [], undefined, 0, .025);
  expect(tiny.items).toBe(items);
  expect(tiny.thumbnails.get(page.id)).toEqual([art]);
  expect(visibleArtwork(index, page, [art.id], undefined, 0, .025).thumbnails.size).toBe(0);
  expect(visibleArtwork(index, page, [], new Set([page.id]), 0, .025).thumbnails.size).toBe(0);
  expect(visibleArtwork(index, page, [], undefined, 0, .5).thumbnails.size).toBe(0);
});
