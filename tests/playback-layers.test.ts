import { expect, test } from "bun:test";
import type { Film } from "../src/player/frames/film";
import { alignLayers } from "../src/player/frames/layers";

const film: Film = {
  images: [], clips: {}, pages: [],
  nodes: [
    { tag: "g", svg: true, attrs: { id: "photo" }, children: [] },
    { tag: "g", svg: true, attrs: { id: "caption" }, children: [] },
    { tag: "g", svg: true, attrs: {}, children: [0] },
    { tag: "g", svg: true, attrs: { transform: "translate(40 0)" }, children: [0] },
    { tag: "g", svg: true, attrs: { id: "title" }, children: [] },
  ],
};

test("moving a wrapped picture under a caption keeps both DOM nodes and their prior frame IDs", () => {
  const photo = {}, caption = {};
  const childNodes = [photo, caption];
  const parent = {
    childNodes,
    moveBefore(node: object, at: object) {
      childNodes.splice(childNodes.indexOf(node), 1);
      childNodes.splice(childNodes.indexOf(at), 0, node);
    },
  } as unknown as Element;
  expect(alignLayers(parent, film, [2, 1], [1, 3])).toEqual([1, 2]);
  expect(childNodes[0]).toBe(caption);
  expect(childNodes[1]).toBe(photo);
});

test("a new layer before a retained picture gets no stale artwork", () => {
  const title = {}, photo = {};
  const caption = { remove: () => childNodes.pop() };
  const childNodes: object[] = [photo, caption];
  const parent = {
    childNodes, ownerDocument: { createComment: () => title },
    querySelector: () => null,
    insertBefore(node: object, at: object) { childNodes.splice(childNodes.indexOf(at), 0, node); },
  } as unknown as Element;
  expect(alignLayers(parent, film, [2, 1], [4, 3])).toEqual([undefined, 2]);
  expect(childNodes[0]).toBe(title);
  expect(childNodes[1]).toBe(photo);
  expect(childNodes).toHaveLength(2);
});
