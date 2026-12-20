import { test, expect } from "bun:test";
import { svgRules, svgDeclarations } from "../src/api/import/svg-cascade";

test("SVG selectors keep source order within each specificity", () => {
  const rules = svgRules(`
    /* Two elements share this palette. */
    #title, g > text.label { fill: red }
    .label { fill: blue }
    svg g text { fill: green }
    .plot text { fill: purple }
    g .label { fill: black }
    * { stroke: none }
  `)!;
  const ranked = rules.sort((a,b) => a.rank - b.rank);
  expect(ranked.map(rule => rule.selector)).toEqual([
    "*", "svg g text", ".label", ".plot text", "g .label", "g > text.label", "#title",
  ]);
  expect(svgDeclarations(ranked.map(rule => rule.body))?.get("fill")).toBe("red");
});

test("SVG declarations prioritize important values, then inline and later values", () => {
  const rules = ["fill: red ! important; stroke: purple; opacity:.8 !important",
    "fill: green; stroke:black; opacity:.2", "FILL: blue; stroke:red; opacity:.5 !IMPORTANT;"];
  expect(Object.fromEntries(svgDeclarations(rules)!)).toEqual({fill:"red", stroke:"red", opacity:".5"});
  expect(svgDeclarations(["fill:url('#gradient')"])?.get("fill")).toBe("url('#gradient')");
});

test("unsupported CSS and excessive selector work request the picture fallback", () => {
  for (const css of ['@import "url";', "@media print { text {fill:red} }", "a:hover{}", "g > {}",
    ".label, {}", "path {fill:red", "g ".repeat(7) + "{}", "a{}".repeat(4097)]) {
    expect(svgRules(css)).toBeUndefined();
  }
  for (const paint of ["fill:url(other.svg#color)", "fill:", "stroke !important", "opacity:1!important!important"]) {
    expect(svgDeclarations([paint])).toBeUndefined();
  }
});
