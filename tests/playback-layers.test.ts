import { expect, test } from "bun:test";
import type { Film } from "../src/player/frames/film";
import { draw } from "../src/player/frames/playback";
import { alignLayers } from "../src/player/frames/layers";

const film: Film = {
  images: [], clips: {}, pages: [], values: [],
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

test("jumping between HTML clips restores retired styles without replacing the page", () => {
  const animation: Film = {
    images: [], clips: {}, pages: ["page"], values: [],
    nodes: [
      { tag: "iframe", svg: false, attrs: {}, children: [], page: 0 },
      { tag: "iframe", svg: false, attrs: {}, children: [], page: 0, styles: [[0, "red"], [1, "blue"]] },
      { tag: "iframe", svg: false, attrs: {}, children: [], page: 0, styles: [[1, "green"], [2, "red"]] },
    ],
  };
  const styles = ["original", null, null];
  const elements = styles.map((_, i) => ({
    getAttribute: () => styles[i],
    setAttribute: (_: string, value: string) => { styles[i] = value; },
    removeAttribute: () => { styles[i] = null; },
  }));
  let queries = 0;
  const body = { querySelectorAll() { queries++; return elements; } };
  const parent = { childNodes: [{ contentDocument: { body } }] } as unknown as Element;
  draw(parent, 0, animation, 1, 0, "");
  expect(styles).toEqual(["red", "blue", null]);
  draw(parent, 0, animation, 2, 1, "");
  expect(styles).toEqual(["original", "green", "red"]);
  draw(parent, 0, animation, 1, 2, "");
  expect(styles).toEqual(["red", "blue", null]);
  draw(parent, 0, animation, 0, 1, "");
  expect(styles).toEqual(["original", null, null]);
  expect(queries).toBe(1);
});
