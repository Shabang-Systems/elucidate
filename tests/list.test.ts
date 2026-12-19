import { expect, test } from "bun:test";
import { listEdit, listRows, markerType, visualLines } from "../src/api/list";
import { runPaint } from "../src/api/text-runs";
import { defaultText, defaultType } from "../src/api/style";
import { layoutRuns, runFont, textLayout } from "../src/components/text-metrics";

test("nesting preserves UTF-16 selections and leaves the next item untouched", () => {
  const text = "🦦\nTwo\nThree";
  const change = listEdit(text, 0, 7, "indent");
  expect(change).toEqual({ from: 0, to: 6, insert: "\t🦦\n\tTwo", start: 1, end: 9 });
  expect(listEdit("\tTwo", 4, 4, "enter").insert).toBe("\n\t");
  expect(listEdit("\tTwo", 0, 0, "outdent")).toMatchObject({ from: 0, to: 1, insert: "" });
  expect(listRows("A\n\tB\n\tC\nD\n\tE", "number").map(row => row.marker))
    .toEqual(["1.", "1.", "2.", "2.", "1."]);
});

test("list numbers start at the margin and share a decimal edge for longer lists", () => {
  const nine = Array(9).fill("item").join("\n");
  expect(listRows(nine, "number").every(row => row.anchor === "start")).toBe(true);
  expect(listRows(nine + "\nitem", "number").every(row => row.anchor === "end")).toBe(true);
  expect(listRows(nine + "\n\tchild", "number").at(-1)?.anchor).toBe("start");
  expect(listRows("item", "disc")[0].anchor).toBe("end");
});

test("explicit marker alignment holds across two digits and font changes leave the body alone", () => {
  const list = Array(11).fill("item").join("\n");
  expect(listRows(list, "number", "start").every(row => row.anchor === "start")).toBe(true);
  expect(listRows("item", "number", "end")[0].anchor).toBe("end");
  const type = { ...defaultType, font: "Calibri", face: "italic" as const };
  expect(markerType(type)).toBe(type);
  expect(markerType({ ...type, bulletFont: "Arial" })).toMatchObject({ font: "Arial", face: "regular" });
  expect(type.font).toBe("Calibri");
});

test("bullet gap only affects horizontal list metrics", () => {
  const style = { ...defaultType, bullet: "disc" as const };
  expect(textLayout(style).paddingLeft).toBe("72px");
  expect(textLayout({ ...style, bulletGap: 0 })).toMatchObject({ paddingLeft: "48px", lineHeight: "1.25" });
  expect(textLayout({ ...style, bullet: "none", bulletGap: 90 }).paddingLeft).toBe("0px");
});

test("list bodies preserve rich text offsets across nesting, emoji and blank lines", () => {
  const text = "🦦\n\tBig\n\nEnd";
  const rows = listRows(text, "number");
  expect(rows.map(row => row.start)).toEqual([0, 4, 8, 9]);
  for (const {start, body} of rows) expect(text.slice(start, start + body.length)).toBe(body);
  const face = runFont(defaultType, { size: 65, bold: true, fill: "#123456" });
  expect(face).toMatchObject({ fontWeight: 700, fontSize: "65px" });
  expect(face).not.toHaveProperty("color");
});

test("markers follow the opening fill after indentation without adopting inline metrics", () => {
  const rows = listRows("🦦\n\tOne two\nThree", "disc");
  const type = { ...defaultType, bulletFont: "Arial", runs: [
    { start: 4, end: 7, fill: "#B9314F", size: 68, bold: true, strokeWidth: 3 },
    { start: 8, end: 11, fill: "#3E7CB1" },
  ] };
  const style = { ...defaultText, typography: type };
  const markers = rows.map(row => runPaint(style, row.start, true));
  expect(markers.map(m => m.fill)).toEqual([style.fill, "#B9314F", style.fill]);
  expect(markers[1].type).toBe(type);
  expect(markers[1].strokeWidth).toBe(style.strokeWidth);
  expect(runPaint(style, rows[1].start).type.size).toBe(68);
});

test("a continuation shares its list marker and inline offsets across visual lines", () => {
  const change = listEdit("Firstcontinued\nNext", 5, 5, "enter", true);
  const text = "First" + change.insert + "continued\nNext";
  expect(change.start).toBe(6);
  expect(listRows(text, "number").map(({marker, start}) => [marker,start])).toEqual([["1.",0],["2.",16]]);
  expect(visualLines(text)).toBe("First\ncontinued\nNext");
  expect(visualLines(text).length).toBe(text.length);
});

test("continuation layout follows list depth without moving style or caret offsets", () => {
  const text = "\t\tA\u2028BC\u2028D\n\tE\u2028\u2028F\nG\u2028H";
  const type = { ...defaultType, bullet:"disc" as const, size:20, bulletGap:5,
    runs:[{ start:4, end:5, bold:true }, { start:5, end:8, italic:true }] };
  const parts = layoutRuns(text, type);
  expect(parts.map(part => text.slice(part.start,part.end)).join("")).toBe(text);
  expect(parts.filter(p => p.indent).map(p => [p.start,p.indent])).toEqual([[4,50],[7,50],[13,25]]);
  expect(parts.find(p => p.start === 4)).toMatchObject({bold:true, end:5});
  expect(parts.find(p => p.start === 7)).toMatchObject({italic:true, end:8});
  expect(layoutRuns(text.slice(2,8), type, 2, 2).filter(p => p.indent)).toEqual(parts.filter(p => p.indent === 50));
  expect(type.runs[1]).toEqual({ start:5, end:8, italic:true });
});

test("emoji alignment keeps joined glyphs, formatting and list offsets intact", () => {
  const body = "A👩🏽‍🔬B❤️C☀︎";
  const type = { ...defaultType, font: "Carlito", runs: [{ start: 2, end: 2 + body.length, bold: true }] };
  const parts = layoutRuns(body, type, 2);
  expect(parts.map(p => body.slice(p.start - 2, p.end - 2))).toEqual(["A", "👩🏽‍🔬", "B", "❤️", "C☀︎"]);
  expect(parts.map(p => runFont(type, p).verticalAlign)).toEqual([undefined, ".12em", undefined, ".12em", undefined]);
  expect(parts.every(p => p.bold)).toBe(true);
  expect(layoutRuns(body, { ...type, font: "Arial" }, 2)).toEqual(type.runs);
  expect(layoutRuns("⌚︎", type)).toEqual([{ start: 0, end: 2 }]);
});
