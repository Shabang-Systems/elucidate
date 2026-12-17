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
