import { expect, test } from "bun:test";
import { OPS } from "../vendor/pdfjs/pdf.min.mjs";
import type { Artwork, Graphics } from "../src/api/media/pdf";
import { paintPath } from "../src/api/media/pdf-path";
import { pathData } from "../src/api/path";

test("a PDF nonzero fill preserves interior contours without drawing a bridge", () => {
  const items: Artwork[] = [];
  const state = { transform: {a:1,b:0,c:0,d:1}, fill:"#111111", alpha:1 } as Graphics;
  const outer = [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}];
  const inner = [{x:2,y:2},{x:2,y:8},{x:8,y:8},{x:8,y:2}];
  paintPath(items, [outer,inner].map(nodes => ({nodes,closed:true})), state, OPS.fill);
  expect(items).toHaveLength(1);
  const { content } = items[0];
  if (content.kind !== "path") throw new Error("expected a compound path");
  expect(pathData(content.nodes,content.closed,10,10)).toBe("M0 0L10 0L10 10L0 10L0 0ZM2 2L2 8L8 8L8 2L2 2Z");
});
