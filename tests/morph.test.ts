import { expect, test } from "bun:test";
import { matchContours, contourPath } from "../src/api/morph/contour";
import { vectorContours } from "../src/api/morph/vector";
import { traceInk } from "../src/api/morph/glyph";
import { hasMoveContent, leftAligned, matchFragments, movingRun, segments } from "../src/api/morph/fragments";
import type { Morph } from "../src/api/animation";

const move: Morph = { mode: "move", from: "a", to: "b", matching: "content", unit: "word" };

test("Move sees empty fields and hidden paragraphs as absent, but preserves literal Text", () => {
  const item = { kind:"object", id:"label", x:10, y:20, width:60, height:30,
    content:{ kind:"text", text:"Text" } } as const;
  expect(hasMoveContent(item)).toBe(true);
  expect(hasMoveContent({...item,show:false})).toBe(false);
  expect(hasMoveContent({...item,opacity:0})).toBe(false);
  expect(hasMoveContent({...item,content:{kind:"text",text:""}})).toBe(false);
  expect(hasMoveContent({...item,paragraphs:[0]})).toBe(false);
  expect(hasMoveContent({...item,paragraphs:[0],content:{kind:"text",text:"one\ntwo"}})).toBe(true);
});

test("unmatched Morph lines and bullets follow the translating textbox", () => {
  const start = { x: 96, y: 96, width: 1728, height: 240 };
  const end = { ...start, x: 118, y: 505 };
  const word = { x: 190, y: 685, width: 120, height: 60, text: "new", opacity: 1 };
  const bullet = { ...word, x: 166, text: "•", marker: "end" as const };
  const middle = movingRun(word, end, start, 0.25);
  expect(middle).toMatchObject({ x: 184.5, y: 582.75 });
  expect(movingRun(bullet, end, start, 0.25)).toMatchObject({ x: middle.x - 24, y: middle.y });
  expect(movingRun(middle, start, end, 0.25)).toEqual(word);
});

test("Move matches repeated words once and retains independent insertions", () => {
  expect(matchFragments(["a", "b", "a"], ["a", "a", "c"], move)).toEqual([[0,0], [1,-1], [2,1], [-1,2]]);
  expect(matchFragments(["a", "b"], ["z", "x"], { ...move, matching: "position" })).toEqual([[0,0], [1,1]]);
  expect(matchFragments(["a", "a"], ["a"], { ...move, matching: "manual", anchors: [[1,0]] }))
    .toEqual([[0,-1], [1,0]]);
});

test("text morph matches surviving words before pairing replacements", () => {
  const morph: Morph = { ...move, mode: "morph" };
  expect(matchFragments(["a", "chicken"], ["a", "new", "chicken"], morph))
    .toEqual([[0, 0], [1, 2], [-1, 1]]);
  expect(matchFragments(["red", "apple"], ["green", "apple"], morph))
    .toEqual([[0, 0], [1, 1]]);
  expect(matchFragments(["a", "b"], ["a", "x", "b"], { ...morph, matching: "position" }))
    .toEqual([[0, 0], [1, 1], [-1, 2]]);
});

test("grapheme units retain combining marks, surrogate pairs and joined emoji", () => {
  expect(segments("e\u0301👩‍🎨!", "grapheme").map(token => token.segment)).toEqual(["e\u0301", "👩‍🎨", "!"]);
});

test("matching normalizes winding and cyclic offsets without flipping a square inside out", () => {
  const points = [{ x:0,y:0 }, { x:8,y:0 }, { x:8,y:8 }, { x:0,y:8 }];
  const spans = matchContours({ points, closed: true },
    { points: [points[1], points[0], points[3], points[2]], closed:true });
  expect(contourPath(spans, 0.5, true)).toBe(contourPath(spans, 0, true));
});

test("manual pins survive Bézier sampling and reverse scrubbing", () => {
  const shape = vectorContours({ kind:"object", id:"a", x:0, y:0, width:100, height:50,
    content: { kind:"path", tool:"pen", closed:false,
      nodes:[{x:0,y:0,handle:{x:0,y:1}}, {x:0.2,y:1}, {x:1,y:0}] } })[0];
  const end = { points:[{x:0,y:0},{x:90,y:10},{x:100,y:0}], closed:false };
  const spans = matchContours(shape, end, [[shape.knots[1], 1]]);
  const halfway = contourPath(spans, 0.5, false);
  expect(halfway).toContain("L55.00 30.00");
  expect(contourPath(spans, 1, false)).toEndWith("L100.00 0.00");
  expect(contourPath(spans, 0.5, false)).toBe(halfway);
});

test("glyph outlines include the counter of an O", () => {
  const alpha = new Uint8ClampedArray(36).fill(255);
  alpha[19] = 0;
  const outlines = traceInk(alpha, 3, 3, 0, 0, 1);
  expect(outlines.map(c => c.points.length)).toEqual([12, 4]);
  expect(outlines.every(c => c.closed)).toBe(true);
});

import { animationStyle, mergeFields } from "../src/api/cels/values";
import { samePaint } from "../src/api/morph/vector";
import { runPaint } from "../src/api/text-runs";
import { defaultCircle, defaultText, defaultType, transparent } from "../src/api/style";
import type { Item } from "../src/components/scene";
import type { Knot } from "../src/api/path";

test("a list move interpolates marker edges once and keeps identical ink opaque", () => {
  const run = { x:100, y:50, width:17, height:60, text:"•", marker:"start" as const, opacity:1 };
  expect(leftAligned(run)).toBe(run);
  expect(leftAligned({ ...run, marker:"end", x:148 })).toEqual({ ...run, x:131 });
  const type = { ...defaultType, bullet:"disc" as const, bulletAlign:"start" as const, bulletGap:20 };
  const a: Item = { id:"a", kind:"object", x:0, y:0, width:320, height:100,
    content:{ kind:"text", text:"Hello" }, style:{ ...defaultText, typography:type } };
  const b: Item = { ...a, style:{ ...defaultText, typography:{ ...type, bulletAlign:"end", bulletGap:24 } } };
  expect(samePaint(a,b)).toBe(false);
  expect(samePaint(a,b,"glyphs")).toBe(true);
  expect(type.bulletAlign).toBe("start");
  expect(type.bulletGap).toBe(20);
  expect(samePaint(a,{ ...b, style:{ ...b.style!, fill:"#FF0000" } },"glyphs")).toBe(false);
});

test("PowerPoint move compares effective paint across a built slide and its successor", () => {
  const item: Item = { id:"title", kind:"object", x:0,y:0,width:400,height:100,
    content:{kind:"text",text:"Training progress"}, style:defaultText };
  expect(samePaint(item, {...item, style:animationStyle(defaultText,item.content)})).toBe(true);
  expect(samePaint(item, {...item, style:{...defaultText,fill:"#abcdef"}})).toBe(false);
  const image: Item = {...item, content:{kind:"image",src:"assets/image.png"}, style:undefined};
  expect(samePaint(image, {...image,style:animationStyle({...defaultCircle,fill:transparent})})).toBe(true);
});

test("text morph resolves mixed-size ink after a hard break, including gaps and markers", () => {
  const style = {...defaultText, typography:{...defaultType, runs:[
    {start:2,end:10,fill:"#B04F78",stroke:"#3E7CB1",strokeWidth:2,size:22,bold:true},
    {start:12,end:16,fill:"#D99A32"},
  ]}};
  expect(runPaint(style,5)).toMatchObject({fill:"#B04F78",stroke:"#3E7CB1",strokeWidth:2,type:{size:22,face:"bold"}});
  expect(runPaint(style,12)).toMatchObject({fill:"#D99A32",type:{size:defaultType.size}});
  for (const offset of [undefined,0,10,16]) expect(runPaint(style,offset).fill).toBe(defaultText.fill);
});

test("player subdivision and outline morph keep each contour separate when knot counts shift", () => {
  const a = {kind:"path",closed:true,nodes:[
    {x:0,y:0},{x:1,y:0},{x:1,y:1},
    {x:.3,y:.3,move:true},{x:.4,y:.3},{x:.5,y:.3},{x:.5,y:.5},
  ]};
  const b = {...a,nodes:[
    {x:0,y:0},{x:.5,y:0},{x:1,y:0},{x:1,y:1},
    {x:.3,y:.3,move:true},{x:.5,y:.3},{x:.5,y:.5},
  ]};
  for (const [start,end] of [[a,b],[b,a]]) {
    const nodes = mergeFields(start,end,.5).nodes as Knot[];
    expect(nodes).toHaveLength(8);
    expect(nodes[4]).toMatchObject({move:true,x:.3,y:.3});
    const outlines = vectorContours({id:"cutout",kind:"object",x:0,y:0,width:100,height:100,
      content:{kind:"path",tool:"pen",closed:true,nodes}});
    expect(outlines.map(o => o.knots.length)).toEqual([4,4]);
    expect(outlines[1].points.every(p => p.x >= 29 && p.x <= 51)).toBe(true);
  }
});
