import { showDeck } from "../src/player/show-deck";
import { pageInsertion } from "../src/api/import/page-field";
import { pageNumbers, pageField } from "../src/api/page-number";
import { playbackPose } from "../src/player/pose";
import { expect, test } from "bun:test";
import { emptyAnimation, type Animation, type SlideLink } from "../src/api/animation";
import { routeMarkers, toggleMarker } from "../src/api/slide-route";
import { beginning, successors } from "../src/player/sequence";
import { editScene, emptyScene } from "../src/api/scene";

const order = ["a", "b", "c", "d", "e"];
function routes(...pairs: string[]): Animation {
  const slideLinks: Record<string, SlideLink> = {};
  for (const pair of pairs) slideLinks[pair] = { from: pair[0], to: pair[1], automatic: false, delay: 0 };
  return { ...emptyAnimation, slideLinks };
}

test("unpinned flags follow the outline or the longest connected branch", () => {
  expect(routeMarkers([], emptyAnimation).ends).toEqual([]);
  expect(routeMarkers(["a"], emptyAnimation)).toEqual({ start: "a", ends: ["a"] });
  expect(routeMarkers(order)).toEqual({ start: "a", ends: ["e"] });
  expect(routeMarkers(order, routes("ae", "ab", "bc"))).toEqual({ start: "a", ends: ["c"] });
  expect(routeMarkers(order, routes("ac", "ab", "ce", "bd"))).toEqual({ start: "a", ends: ["d"] });
  expect(routeMarkers(order, routes("ab", "cd", "de")).ends).toEqual(["b"]);
  expect(routeMarkers(order, routes("ab", "ac", "bc", "cd", "da")).ends).toEqual(["d"]);
});

test("pinning an automatic endpoint changes only that marker, and releasing it follows new links", () => {
  let data = routes("ab", "bc");
  toggleMarker(data, "c", "end");
  data = { ...routes("ab","bc","cd"), ends: data.ends };
  expect(routeMarkers(order, data)).toEqual({ start: "a", ends: ["c"] });
  data = structuredClone(data);
  toggleMarker(data, "b", "start");
  expect(routeMarkers(order, data)).toEqual({ start: "b", ends: ["c"] });
  data = structuredClone(data);
  toggleMarker(data, "c", "end");
  expect(routeMarkers(order, data)).toEqual({ start: "b", ends: ["d"] });
  expect(routeMarkers(order, { ...data, slideLinks: routes("be").slideLinks }).ends).toEqual(["e"]);
  expect(routeMarkers(["a","c","d"], data)).toEqual({ start: "a", ends: ["a"] });
});

test("the player stops at the automatic square even when a route loops", () => {
  const slide = { x: 0, y: 0, width: 100, height: 100, children: [], name: null };
  const deck = { ...emptyScene, order: ["a","b"], slides: { a: slide, b: slide }, animation: routes("ab","ba") };
  const [second] = successors(deck, beginning(deck));
  expect(second.owner).toBe("b");
  expect(successors(deck, second)).toEqual([]);
});

test("page numbers follow shortest paths, including loops, branches and a pinned start", () => {
  const deck = { ...emptyScene, order, animation: routes("ac","ab","bd","cd","da","ad") };
  expect([...pageNumbers(deck)]).toEqual([["a",1],["c",2],["b",2],["d",2]]);
  expect([...pageNumbers({ ...deck, animation: { ...deck.animation, start:"b" } })])
    .toEqual([["b",1],["d",2],["a",3],["c",4]]);
  expect([...pageNumbers({ ...deck, animation: { ...emptyAnimation, start:"c" } })])
    .toEqual([["c",1],["d",2],["e",3]]);
});

test("a page field on a transition source keeps its own number and editable source", () => {
  const box = { x: 0, y: 0, width: 100, height: 100 };
  const deck = { ...emptyScene, order, animation: routes("ac","cb"), objectOrder:["n"],
    slides: Object.fromEntries(order.map(id => [id, { ...box, children: id === "c" ? ["n"] : [], name:null }])),
    objects: { n: { ...box, parent:"c", content: { kind:"text" as const, text:pageField } } } };
  const pose = playbackPose(deck, {owner:"c",index:0}, "b")();
  expect(pose[1].content).toEqual({kind:"text",text:"2"});
  expect(deck.objects.n.content.text).toBe(pageField);
});

test("PPTX numbers stay live only when physical page order matches the route", () => {
  const item = { x: 0, y: 0, width: 120, height: 72, parent: "c", content: { kind: "text" as const, text: pageField } };
  const deck = { ...emptyScene, order, animation: routes("ab", "bc"), objects: { n: item } };
  const visible = { ...item, content: { ...item.content, text: "3" } };
  expect(pageInsertion(deck, "n", item, 3)).toEqual({ item: visible, pageNumber: true });
  expect(pageInsertion(deck, "n", visible, 3)).toEqual({ item: visible, pageNumber: true });
  expect(pageInsertion(deck, "n", visible, 4)).toEqual({ item: visible, pageNumber: false });
  const changed = { ...deck, animation: routes("ac") };
  expect(pageInsertion(changed, "n", item, 3)).toEqual({
    item: { ...item, content: { kind: "text", text: "2" } }, pageNumber: false,
  });
  expect(pageInsertion(changed, "n", visible, 3)).toEqual({ item: visible });
});

const box = { x:0, y:0, width:100, height:100 };
const outline = { ...emptyScene, order,
  slides: Object.fromEntries(order.map(id => [id, {...box, children:[], name:id, notes:id}])) };

test("an isolated Start stays a one-slide show even with a distant pinned End", () => {
  const source = {...outline, animation:{ ...routes("ab","bc"), start:"d", ends:["c"],
    sequences: {a:[], d:[]}, endDelays: {c:1}, introduced:{hidden:"a"} },
    objectOrder:["hidden","shown"], objects:{
      hidden:{...box, parent:"a",content:{kind:"image" as const,src:"private"}},
      shown:{...box, parent:"d",content:{kind:"text" as const,text:"3"}},
    }};
  const show = showDeck(source);
  expect(show.order).toEqual(["d"]);
  expect(Object.keys(show.slides)).toEqual(["d"]);
  expect(Object.keys(show.objects)).toEqual(["shown"]);
  expect(show.animation?.slideLinks).toEqual({});
  expect(show.animation?.sequences).toEqual({d:[]});
  expect(show.animation?.introduced).toEqual({});
  expect(show.animation?.endDelays).toEqual({});
  expect(successors(show, beginning(show))).toEqual([]);
  expect(source.order).toHaveLength(5);
});

test("an End stops both implicit outline order and explicit links after its own builds", () => {
  const frame = {id:"final",name:"",delay:0,automatic:false};
  for (const graph of [routes(), routes("bc","cd","de")]) {
    const show = showDeck({...outline, animation:{...graph,start:"b",ends:["c"],sequences:{c:[frame]}}});
    expect(show.order).toEqual(["b","c"]);
    expect(successors(show, {owner:"c",index:0})[0].index).toBe(1);
    expect(successors(show, {owner:"c",index:1})).toEqual([]);
  }
});

test("the show includes every reachable branch once and retains links through a loop", () => {
  const show = showDeck({...outline,animation:{...routes("db","da","bc","ac","cd","ce"),start:"d",ends:["e"]}});
  expect(show.order).toEqual(["d","a","b","c","e"]);
  expect(successors(show,beginning(show)).map(c=>c.owner)).toEqual(["a","b"]);
  expect(show.animation?.slideLinks?.cd.from).toBe("c");
});

test("imported endpoints drive playback without removing hidden slides or taking over an existing show", () => {
  const deck = structuredClone(emptyScene);
  const pages = order.map(id => ({ id, name:id, ...box, items:[] }));
  editScene(deck, { type:"edit", payload:{ type:"importSlides", pages,
    animation:{...routes(),start:"b",ends:["b"]} } });
  expect(deck.order).toEqual(order);
  expect(showDeck(deck).order).toEqual(["b"]);
  editScene(deck, { type:"edit", payload:{ type:"importSlides",
    pages:[{id:"f",name:"f",...box,items:[]}], animation:{...routes(),start:"f",ends:["f"]} } });
  expect(deck.order).toEqual([...order,"f"]);
  expect(showDeck(deck).order).toEqual(["b"]);
});
