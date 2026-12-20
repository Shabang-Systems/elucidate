import { editPageStream } from "../src/player/pdf-stream";
import { expect, test } from "bun:test";
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from "../vendor/export/pdf-lib.mjs";
import { saveAsset } from "../src/api/media/assets";
import { exportPdf } from "../src/player/pdf-pages";

test("only the complete source can reuse the original PDF catalog and byte stream", async () => {
  const original = await PDFDocument.create();
  original.addPage([100, 200]);
  original.addPage([200, 100]);
  const name = PDFName.of("PageLayout");
  original.catalog.set(name, PDFName.of("TwoPageLeft"));
  const bytes = await original.save();
  const pdf = await saveAsset(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const pages = [1, 2].map(pdfPage => ({ pdf, pdfPage, pageCount: 2 }));
  expect(await exportPdf(pages)).toEqual(bytes);
  for (const subset of [pages.slice(0, 1), pages.slice().reverse(), [pages[0], pages[0]]]) {
    const result = await exportPdf(subset);
    const copy = await PDFDocument.load(new Uint8Array(result).buffer);
    expect(copy.catalog.get(name)).toBeUndefined();
    expect(copy.getPageCount()).toBe(subset.length);
  }
});

test("merged PDF layers keep page references and default visibility across opposite base states", async () => {
  const key = PDFName.of("OCProperties");
  const pages = [];
  for (const base of ["ON", "OFF"]) {
    const original = await PDFDocument.create();
    const ctx = original.context;
    const group = ctx.register(ctx.obj({ Type: PDFName.of("OCG") }));
    const groups = ctx.obj([group]);
    const settings = ctx.obj({ BaseState: PDFName.of(base), OFF: base === "ON" ? groups : ctx.obj([]) });
    original.catalog.set(key, ctx.obj({ OCGs: groups, D: settings }));
    original.addPage([100, 100]).node.set(PDFName.of("Resources"), ctx.obj({ Properties: ctx.obj({ Layer: group }) }));
    const pdf = await saveAsset(new Blob([new Uint8Array(await original.save())], { type: "application/pdf" }));
    pages.push({ pdf, pdfPage: 1, pageCount: 1 });
  }
  const merged = await PDFDocument.load(new Uint8Array(await exportPdf(pages)).buffer);
  const layers = merged.catalog.lookup(key) as PDFDict;
  const settings = layers.lookup(PDFName.of("D")) as PDFDict;
  const hidden = settings.lookup(PDFName.of("OFF")) as PDFArray;
  expect(hidden.size()).toBe(2);
  for (const [index, page] of merged.getPages().entries()) {
    const resources = page.node.lookup(PDFName.of("Resources")) as PDFDict;
    const props = resources.lookup(PDFName.of("Properties")) as PDFDict;
    expect(props.lookup(PDFName.of("Layer"))).toBe(hidden.lookup(index));
  }
});

import { sourcePage } from "../src/player/pdf-overlay";
import type { Item } from "../src/components/scene";

test("an added vector forces composition and never returns the unchanged original", async () => {
  const original = await PDFDocument.create();
  original.addPage([120, 120]);
  const bytes = await original.save();
  const pdf = await saveAsset(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const layer: Item = { kind: "object", id: "new", x: 10, y: 12, width: 20, height: 40, content: { kind: "rectangle" } };
  expect(vectorOverlay(layer)).toBe(true);
  expect(vectorOverlay({ ...layer, rotation: 30 })).toBe(true);
  expect(sourcePage([layer], [])).toBeUndefined();
  const mixed = await exportPdf([{ pdf, pdfPage: 1, pageCount: 1,
    overlay: { matrix: [1, 0, 0, 1, 0, 0], batches: [
      {mode:"vector", width: 120, height: 120, layers: [{...layer, rotation:30}, layer]},
    ] } }]);
  expect(new TextDecoder().decode(mixed)).not.toContain("/Subtype /Image");
  expect(mixed).not.toEqual(bytes);
  const copy = await PDFDocument.load(new Uint8Array(mixed).buffer);
  expect(copy.getPageCount()).toBe(1);
});

import { paintedBounds } from "../src/player/painted-bounds";
import { pdfBatches, layerMatrix, vectorOverlay } from "../src/player/pdf-batches";

test("PDF snapshot trims include faint edge pixels and align downsampled origins", () => {
  const data = new Uint8ClampedArray(32*64*4);
  const image = {data,width:32,height:64};
  expect(paintedBounds(image)).toBeUndefined();
  data[(18*32+11)*4+3] = 1;
  data[(28*32+31)*4+3] = 255;
  expect(paintedBounds(image)).toEqual({x:8,y:32,width:24,height:16});
});

test("PDF layers retain slide-local stacking and fall back together for clipped artwork", () => {
  const surface: Item = {kind:"slide",id:"slide",x:400,y:320,width:240,height:160};
  const label: Item = {...surface,kind:"object",id:"label",content:{kind:"text",text:"Test"}};
  const shape: Item = {...label,id:"box",content:{kind:"rectangle"}};
  const image: Item = {...label,id:"image",x:430,y:330,content:{kind:"image",src:"assets/art.png"}};
  const batches = pdfBatches([surface,label,shape,image,{...shape,show:false},label])!;
  expect(batches.map(b => b.mode)).toEqual(["snapshot","vector","image","snapshot"]);
  expect(batches[2].layers[0]).toMatchObject({x:30,y:10});
  for (const adjustment of [{oval:100}, {grayscale:80}, {contrast:40}, {brightness:-35}]) {
    const style = {fill:"#00000000", stroke:"#00000000", strokeWidth:0, ...adjustment};
    const adjusted = pdfBatches([surface,image,{...image,id:"copy",style}]);
    expect(adjusted?.map(b => b.mode)).toEqual(["image","snapshot"]);
  }
  expect(pdfBatches([surface,image,{...label,frame:"frame"}])).toBeUndefined();
});

test("all eight PDF image orientations preserve the same box and source corners", () => {
  for (const transpose of [false,true]) for (const mx of [false,true]) for (const my of [false,true]) {
    const layer: Item = {id:"photo",kind:"object",x:20,y:15,width:80,height:40,
      content:{kind:"image",src:"assets/photo.jpg",mirror:[mx,my],transpose}};
    const [a,b,c,d,e,f] = layerMatrix(layer,100);
    for (const x of [0,1]) for (const y of [0,1]) {
      const [u,v] = transpose ? [y,x] : [x,y];
      expect(a*x+c*(1-y)+e).toBe(20+80*(mx ? 1-u : u));
      expect(b*x+d*(1-y)+f).toBe(85-40*(my ? 1-v : v));
    }
  }
});

test("two builds share one original 40px PNG stream despite different crops", async () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAAbElEQVR4nO2WMQrAMAwDbdF/tz9316SDOkUuqW4VyYEgIllV0QFarGGxEChlIxbvX/Xxkmey8GJH62SbiGgCFquAzPTA4v2rTv7nosMVVTQOL9eIn5MM6FQzFn9ludaBhXdbPOGqZUCnip+Lb/YMD0cRAJXAAAAAAElFTkSuQmCC";
  const src = await saveAsset(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], {type:"image/png"}));
  const surface: Item = {kind:"slide",id:"slide",x:0,y:0,width:200,height:100};
  const pages = [0,.25].map(left => ({
    width:200, height:100, batches:pdfBatches([surface,{
      ...surface, id:"photo",kind:"object",content:{kind:"image",src,crop:[left,0,0,0]},
    }])!,
  }));
  const bytes = await exportPdf(pages);
  const pdf = await PDFDocument.load(new Uint8Array(bytes).buffer);
  expect(pdf.getPageCount()).toBe(2);
  const streams = new TextDecoder().decode(bytes);
  expect(streams.match(/\/Subtype \/Image\b/g)).toHaveLength(1);
  expect(streams).toContain("/Width 40");
  expect(streams).toContain("/Height 40");
});

import fontkit from "../vendor/export/fontkit.mjs";
import { defaultText, defaultType } from "../src/api/style";

test("all four PDF faces keep aligned glyph offsets when subsetted", async () => {
  for (const face of ["400-normal","400-italic","700-normal","700-italic"]) {
    const file = Bun.file(new URL("../vendor/carlito/carlito-"+face+".woff",import.meta.url));
    const font = fontkit.create(new Uint8Array(await file.arrayBuffer()));
    expect(font.underlinePosition).toBeLessThan(0);
    expect(font.underlineThickness).toBeGreaterThan(0);
    expect(font["OS/2"].yStrikeoutPosition).toBeGreaterThan(0);
    expect(font["OS/2"].yStrikeoutSize).toBeGreaterThan(0);
    expect(font.loca.offsets.every(offset => offset % 4 === 0)).toBe(true);
    expect(font.hasGlyphForCodePoint("λ".codePointAt(0)!)).toBe(true);
  }
});

test("PDF text can mix embedded families when every requested face is available", () => {
  const page: Item = {kind:"slide",id:"slide",x:0,y:0,width:800,height:600};
  const label: Item = {...page,id:"title",kind:"object",content:{kind:"text",text:"Training Witnesses"},
    style:{...defaultText,typography:{...defaultType,font:"Carlito",underline:true,runs:[{start:0,end:8,bold:true,underline:false,strikethrough:true}]}}};
  const mixed = {...label,style:{...label.style!,typography:{...label.style!.typography!,runs:[{start:0,end:8,font:"Arial"}]}}};
  expect(pdfBatches([page,label])?.[0].mode).toBe("text");
  expect(pdfBatches([page,mixed])).toBeUndefined();
  const type = mixed.style.typography;
  type.runs[0].font = "font:assets/regular.fntdata,,,#Example";
  expect(pdfBatches([page,mixed])?.[0].mode).toBe("text");
  Object.assign(type.runs[0],{bold:true});
  expect(pdfBatches([page,mixed])).toBeUndefined();
  type.runs[0].font = "font:assets/regular.fntdata,assets/bold.fntdata,,#Example";
  expect(pdfBatches([page,mixed])?.[0].mode).toBe("text");
  type.font = "font:assets/regular.fntdata,,,#Switzer";
  expect(pdfBatches([page,mixed])).toBeUndefined();
  const missing = {...defaultType,font:"fallback:Heading",runs:[{start:0,end:8,font:"fallback:Body"}]};
  expect(pdfBatches([page,{...label,style:{...defaultText,typography:missing}}])?.[0].mode).toBe("text");
  expect(pdfBatches([page,{...label,rotation:10}])?.[0].mode).toBe("text");
});

test("PDF text transforms carry the original baseline through flips, stretch and rotation", () => {
  for (const transpose of [false,true]) for (const mx of [false,true]) for (const my of [false,true]) {
    for (const rotation of [-90,0,37,180]) {
      const layer: Item = {id:"text",kind:"object",x:30,y:25,width:240,height:60,rotation,stretch:[1.5,.5],
        content:{kind:"text",text:"Label"},style:{...defaultText,typography:{...defaultType,transpose,mirror:[mx,my]}}};
      const [width,height] = transpose ? [120,160] : [160,120];
      const [a,b,c,d,e,f] = layerMatrix(layer,300,width,height);
      const angle = rotation*Math.PI/180;
      for (const [x,y] of [[0,0],[.5,.5],[.2,.65],[1,1]]) {
        const u = ((transpose ? y : x)-.5)*240*(mx ? -1 : 1);
        const v = ((transpose ? x : y)-.5)*60*(my ? -1 : 1);
        expect(a*x*width+c*(1-y)*height+e).toBeCloseTo(150+u*Math.cos(angle)-v*Math.sin(angle));
        expect(b*x*width+d*(1-y)*height+f).toBeCloseTo(245-u*Math.sin(angle)-v*Math.cos(angle));
      }
    }
  }
});

test("filled compound paths export without a page bitmap", async () => {
  const surface: Item = {kind:"slide",id:"slide",x:0,y:0,width:200,height:100};
  const path: Item = {...surface,kind:"object",id:"outline",style:{...defaultText,typography:null},
    content:{kind:"path",tool:"pen",closed:true,nodes:[
      {x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1},
      {move:true,x:.1,y:.1},{x:.1,y:.9},{x:.9,y:.9},{x:.9,y:.1},
    ]}};
  const batches = pdfBatches([surface,path])!;
  expect(batches[0].mode).toBe("vector");
  const data = await exportPdf([{width:200,height:100,batches}]);
  expect(new TextDecoder().decode(data)).not.toContain("/Subtype /Image");
  expect(vectorOverlay({...path,rotation:30})).toBe(true);
  expect(vectorOverlay({...path,style:{...path.style!,strokeWidth:3}})).toBe(true);
});

import { pageTransform } from "../src/api/media/pdf-layout";
import { defaultPath } from "../src/api/style";

// Bun has no DOMMatrix. Both fixtures hold the source page at its original pose.
class PageMatrix {
  a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
  translate() { return this; }
  rotate() { return this; }
  scale() { return this; }
  inverse() { return this; }
  transformPoint(point: DOMPointInit) { return point; }
}

test("a copied PDF page keeps mixed additions in drawing order and retains editable layers", () => {
  const original = globalThis.DOMMatrix;
  globalThis.DOMMatrix = PageMatrix as unknown as typeof DOMMatrix;
  try {
    const page: Item = {kind:"slide",id:"page",x:0,y:0,width:200,height:120};
    const art = { x:0, y:0, width:100, height:50, content:{kind:"rectangle" as const} };
    const source = { layout:{width:200,height:120,items:[art]}, page: {getViewport: () => ({transform:[1,0,0,-1,0,120]})} };
    const label: Item = { ...art, kind:"object", id:"label", content:{kind:"text",text:"Caption"},
      style:{...defaultText,typography:{...defaultType,font:"Carlito"}} };
    const output = sourcePage([page,
      {...art,kind:"object",id:"original",pdf:"assets/a.pdf",pdfIndex:0},
      {...art,kind:"object",id:"shape",rotation:45}, label,
      {...label,id:"fallback",style:defaultText},
      {...art,kind:"object",id:"image",content:{kind:"image",src:"assets/a.png"}},
    ], [source as unknown as Parameters<typeof sourcePage>[1][number]]);
    expect(output?.overlay?.batches.map(b => b.mode)).toEqual(["vector","text","snapshot","image"]);
    expect(output?.overlay?.batches.flatMap(b => b.layers.map(l => l.id))).toEqual(["shape","label","fallback","image"]);
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
  }
});

test("a PDF page yields to its members' animation and returns when their appearance settles", () => {
  const original = globalThis.DOMMatrix;
  globalThis.DOMMatrix = PageMatrix as unknown as typeof DOMMatrix;
  try {
    const art = { x:0, y:0, width:100, height:50, content:{kind:"rectangle" as const} };
    const layout = {width:200, height:50, items:[art, {...art,x:100}]};
    const members: Item[] = layout.items.map((item, i) => ({
      ...item, kind:"object", id:i ? "red" : "blue", pdf:"assets/a.pdf", pdfIndex:i,
    }));
    const timing = {ease:"linear",duration:1};
    const blink = {...timing,blinks:1};
    for (const red of [{show:true}, {show:false}, {paragraphs:[1]}, {appear:"fade"},
      {timing:blink}, {emphasisTiming:blink}, {timing:{...timing,flash:"in" as const}},
      {timing:{...timing,temporaryOpacity:.5}}]) {
      expect(pageTransform(layout,members,{red})).toBeUndefined();
    }
    expect(pageTransform(layout,members,{other:{timing:blink}})).toBeDefined();
    expect(pageTransform(layout,members)).toBeDefined();
    const [blue, red] = members;
    expect(pageTransform(layout,[blue,{...red,stretch:[2,1]}])).toBeUndefined();
    const partial = {...red,reveal:{effect:"wipe",progress:.5,exiting:true}};
    expect(pageTransform(layout,[blue,partial])).toBeUndefined();
    const page: Item = {...art,kind:"slide",id:"page",width:200};
    expect(pdfBatches([page,blue,partial],layout)?.map(batch => batch.mode)).toEqual(["vector","snapshot"]);
    const grouped = [blue,partial].map(item => ({...item,groups:["art"]}));
    const separate = pdfBatches([page,...grouped],layout)!;
    expect(separate.map(batch => batch.mode)).toEqual(["vector","snapshot"]);
    expect(separate[1].layers[0].groups).toEqual([]);
    const shared = grouped.map(item => ({...item,reveal:partial.reveal}));
    const extra: Item = {...art,id:"extra",kind:"object"};
    const together = pdfBatches([page,...shared,extra],layout)!;
    expect(together.map(batch => batch.mode)).toEqual(["snapshot","vector"]);
    expect(together[0].layers.map(item => item.groups)).toEqual([["art"],["art"]]);
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
  }
});

test("an edited PDF curve cannot reuse a page with a different incoming tangent", () => {
  const original = globalThis.DOMMatrix;
  globalThis.DOMMatrix = PageMatrix as unknown as typeof DOMMatrix;
  try {
    const middle = { x:.5, y:.5, handle:{x:.2,y:.1} };
    const nodes = [{x:0,y:0}, middle, {x:1,y:1}];
    const path = { x:0,y:0,width:100,height:100,style:defaultPath,
      content:{ kind:"path" as const, closed:false,tool:"pen" as const,nodes } };
    const layout = {width:100,height:100,items:[path]};
    for (const incoming of [{x:0,y:0},{x:-.2,y:-.1}]) {
      const item: Item = {...path, kind:"object",id:"curve",pdfIndex:0,
        content:{...path.content,nodes:[nodes[0],{...middle,incoming},nodes[2]]}};
      expect(!!pageTransform(layout,[item])).toBe(incoming.x !== 0);
    }
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
  }
});

test("the original PDF page can be reused only while both stroke caps still match", () => {
  const original = globalThis.DOMMatrix;
  globalThis.DOMMatrix = PageMatrix as unknown as typeof DOMMatrix;
  try {
    for (const cap of ["flat", "round", "square"] as const) {
      const path = {
        x: 0, y: 0, width: 90, height: 10,
        content: { kind: "path" as const, closed: false, tool: "line" as const, nodes: [{x:0,y:0},{x:1,y:1}] },
        style: { ...defaultPath, startCap: cap, endCap: cap },
      };
      const layout = { width: 100, height: 100, items: [path] };
      const item: Item = { ...path, kind: "object", id: "line", pdfIndex: 0 };
      expect(pageTransform(layout, [item])).toBeDefined();
      for (const field of ["startCap", "endCap"]) {
        const style = { ...path.style, [field]: cap === "flat" ? "square" : "flat" };
        expect(pageTransform(layout, [{ ...item, style }])).toBeUndefined();
      }
    }
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
  }
});

async function pageOperators(data: Uint8Array) {
  const pdf = await PDFDocument.load(new Uint8Array(data).buffer);
  const streams = pdf.getPages()[0].node.Contents() as PDFArray;
  return new TextDecoder().decode(decodePDFRawStream(streams.lookup(0) as PDFRawStream).decode());
}

test("PDF vectors preserve a limited miter and the next rectangle's bevel independently", async () => {
  const surface: Item = {kind:"slide",id:"slide",x:0,y:0,width:400,height:300};
  const corner: Item = {kind:"object",id:"corner",x:40,y:90,width:120,height:100,
    style:{...defaultPath,strokeJoin:"miter",miterLimit:2.5},
    content:{kind:"path",tool:"pen",closed:false,nodes:[{x:0,y:1},{x:.5,y:0},{x:1,y:1}]}};
  const rect: Item = {...corner,id:"rect",x:200,style:{...defaultPath,strokeJoin:"bevel"},content:{kind:"rectangle"}};
  const batches = pdfBatches([surface,corner,rect])!;
  const ops = await pageOperators(await exportPdf([{width:400,height:300,batches}]));
  expect(ops).toContain("0 j\n2.5 M");
  expect(ops).toContain("2 j\n10 M");
});

test("stretched PDF artwork scales the stroke in the same coordinates as the shaft", async () => {
  const surface: Item = {kind:"slide",id:"slide",x:0,y:0,width:400,height:300};
  const path: Item = {kind:"object",id:"path",x:40,y:90,width:240,height:50,stretch:[2,.5],
    style:{...defaultPath,strokeWidth:4,startCap:"flat",endCap:"flat"},
    content:{kind:"path",tool:"pen",closed:false,nodes:[{x:0,y:0},{x:1,y:1}]}};
  const batches = pdfBatches([surface,path])!;
  const ops = await pageOperators(await exportPdf([{width:400,height:300,batches}]));
  expect(ops).toContain("2 0 0 0.5 40 160 cm");
  expect(ops).toContain("4 w");
  expect(ops).toContain("120 100 l");
});

test("a rotated cubic with a dot and arrow keeps its shaft and both tips as PDF vectors", async () => {
  const surface: Item = {kind:"slide",id:"slide",x:0,y:0,width:400,height:300};
  const curve: Item = {kind:"object",id:"curve",x:40,y:90,width:240,height:100,rotation:15,
    style:{...defaultPath,startCap:"dot",endCap:"arrow"},
    content:{kind:"path",tool:"pen",closed:false,nodes:[
      {x:0,y:.5,handle:{x:.25,y:-.5}},{x:1,y:.5,incoming:{x:-.25,y:.5}},
    ]}};
  const batches = pdfBatches([surface,curve])!;
  expect(batches[0].mode).toBe("vector");
  const data = await exportPdf([{width:400,height:300,batches}]);
  const ops = await pageOperators(data);
  expect(ops).toContain("60 0 180 100 240 50 c");
  expect(ops).toContain("-4 -2.5 m");
  expect(ops).toContain("-4 2.5 l");
  expect(ops).toContain("2.25");
  expect(ops.match(/^S$/gm)).toHaveLength(2);
  expect(new TextDecoder().decode(data)).not.toContain("/Subtype /Image");
});

test("custom arrow sizes shorten the PDF centerline without converting it to dashes", async () => {
  const surface: Item = {kind:"slide",id:"slide",x:0,y:0,width:300,height:200};
  const line: Item = {kind:"object",id:"line",x:20,y:50,width:200,height:1,
    style:{...defaultPath,strokeWidth:10,startCap:"triangle",endCap:"stealth",
      startCapSize:{length:"med",width:"sm"},endCapSize:{length:"lg",width:"med"}},
    content:{kind:"path",tool:"line",closed:false,nodes:[{x:0,y:.5},{x:1,y:.5}]}};
  const batches = pdfBatches([surface,line])!;
  const data = await exportPdf([{width:300,height:200,batches}]);
  const ops = await pageOperators(data);
  expect(ops).toContain("25 0.5 m\n170 0.5 l");
  expect(ops.match(/^S$/gm)).toHaveLength(1);
});

import { PdfMarkers } from "../src/player/pdf-markers";

test("PDF list markers trace the local font at the text baseline and reuse geometry across rows", () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "document");
  const draws: [string, number, number][] = [];
  const ctx = {
    font: "", letterSpacing: "", scale() {},
    measureText: () => ({ width: 30 }),
    fillText(text: string, x: number, y: number) { draws.push([text, x, y]); },
    getImageData: () => {
      const data = new Uint8ClampedArray(canvas.width * canvas.height * 4);
      for (let i = 20; i < 100; i++) data.fill(255, 4*(i*canvas.width+20), 4*(i*canvas.width+100));
      return { data };
    },
  };
  const canvas = { width:0, height:0, getContext: () => ctx };
  Object.defineProperty(globalThis, "document", { configurable:true, value:{ createElement: () => canvas } });
  try {
    const markers = new PdfMarkers();
    const type = { ...defaultType, size:20, font:"Carlito", bulletFont:"Arial", letterSpacing:1 };
    const run = { x:30, y:50, width:20, height:24, marker:"end" as const, text:"10.", baseline:18, opacity:1 };
    const path = markers.path(run,type);
    expect(path).toMatch(/^M.*[zZ]$/);
    expect(ctx.font).toContain("Arial");
    expect(ctx.letterSpacing).toBe("1px");
    expect(canvas.width).toBeGreaterThan(2*384);
    expect(markers.path({...run,y:80,opacity:.5},type)).toBe(path);
    expect(draws).toEqual([["10.",10,28]]);
    expect(markers.path({...run,marker:"start"},type)).not.toBe(path);
  } finally {
    if (prior) Object.defineProperty(globalThis, "document", prior);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

import { patternCell } from "../src/api/media/pdf-tile";

test("PDF tiling keeps the pattern origin and swaps periods for a quarter turn", () => {
  const matrix = { a: 0, b: 2, c: -3, d: 0, e: 11, f: 21 } as DOMMatrix;
  expect(patternCell(matrix, -4, 5)).toEqual({ x: 11, y: 21, width: 15, height: 8 });
  expect(patternCell(matrix, 0, 5)).toBeUndefined();
  matrix.a = 1;
  expect(patternCell(matrix, 4, 5)).toBeUndefined();
});

test("a reopened PDF can only substitute its original page for verified image assets", () => {
  const original = globalThis.DOMMatrix;
  globalThis.DOMMatrix = PageMatrix as unknown as typeof DOMMatrix;
  try {
    const image = { x: 0, y: 0, width: 100, height: 80, content: { kind: "image" as const, src: "" } };
    const item: Item = { ...image, id: "picture", kind: "object", pdfIndex: 0,
      content: { kind: "image", src: "assets/red.png" } };
    const layout = { width: 100, height: 80, items: [image] };
    expect(pageTransform(layout, [item])).toBeUndefined();
    const raster = { pixels: "red", checks: new Map(), matches: new Set(["assets/red.png"]) };
    const verified = { ...layout, items: [{ ...image, raster }] };
    expect(pageTransform(verified, [item])).toBeDefined();
    for (const change of [{oval:100}, {grayscale:80}, {contrast:40}, {brightness:-35}]) {
      const style = {fill:"#00000000", stroke:"#00000000", strokeWidth:0, ...change};
      expect(pageTransform(verified, [{ ...item, style }])).toBeUndefined();
    }
    expect(pageTransform(verified, [{ ...item, content: { kind: "image", src: "assets/blue.png" } }])).toBeUndefined();
    const tile = { enabled: true, x: -2, y: 3, width: 20, height: 30, flipX: false, flipY: false };
    const tiled = { ...layout, items: [{ ...image, raster, content: { ...image.content, tile } }] };
    const content = { kind: "image" as const, src: "assets/red.png", tile };
    expect(pageTransform(tiled, [{ ...item, content }])).toBeDefined();
    expect(pageTransform(tiled, [item])).toBeUndefined();
    expect(pageTransform(tiled, [{ ...item, content: { ...content, tile: { ...tile, x: 1 } } }])).toBeUndefined();
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
  }
});

test("PDF shear keeps the cropped source inside its oriented selection box", () => {
  for (const shear of [-.25, .25]) for (const transpose of [true,false])
    for (const mx of [true,false]) for (const my of [true,false]) {
      const layer: Item = {id:"photo",kind:"object",x:20,y:15,width:80,height:40,
        content:{kind:"image",src:"assets/photo.jpg",mirror:[mx,my],transpose,shear}};
      const [a,b,c,d,e,f] = layerMatrix(layer,100);
      for (const x of [0,1]) for (const y of [0,1]) {
        const projected = .75*x + (shear > 0 ? y : 1-y)*.25;
        const [u,v] = transpose ? [y,projected] : [projected,y];
        expect(a*x+c*(1-y)+e).toBe(20+80*(mx ? 1-u : u));
        expect(b*x+d*(1-y)+f).toBe(85-40*(my ? 1-v : v));
      }
    }
});

import { annotationForms } from "../src/player/pdf-original";

test("an overlay paints above annotation forms without changing another build of the same page", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([120, 120]);
  const ctx = doc.context;
  const stream = ctx.flateStream(new TextEncoder().encode("1 0 0 rg 0 0 40 40 re f"), {
    Type: "XObject", Subtype: "Form", BBox: [0, 0, 40, 40],
  });
  const normal = ctx.obj({ On: ctx.register(stream) });
  const widget = ctx.register(ctx.obj({ Subtype: PDFName.of("Widget"), AS: PDFName.of("On"), AP: ctx.obj({ N: normal }) }));
  const link = ctx.register(ctx.obj({ Subtype: PDFName.of("Link") }));
  const key = PDFName.of("Annots");
  page.node.set(key, ctx.obj([widget, link]));
  page.node.set(PDFName.of("Contents"), ctx.obj([ctx.register(ctx.flateStream(new TextEncoder().encode("0 g")))]));
  const bytes = new Uint8Array(await doc.save());
  const pdf = await saveAsset(new Blob([bytes], { type: "application/pdf" }));
  const original = await PDFDocument.load(bytes.buffer);
  const fit: [number,number,number,number,number,number] = [1,0,0,1,10,20];
  const rect = [10,20,50,60];
  const annotations = annotationForms(original, 0, [{ id: widget.objectNumber + "R", rect, fit }]);
  expect(annotations?.forms).toHaveLength(1);
  expect(annotationForms(original, 0, [{ id: link.objectNumber + "R", rect, fit }])).toBeUndefined();
  const source = { pdf, pdfPage: 1, pageCount: 1 };
  const layer: Item = { kind:"object", id:"cover", x:15, y:65, width:20, height:20, content:{ kind:"rectangle" } };
  const data = await exportPdf([source, { ...source, overlay: { annotations, matrix:[1,0,0,1,0,0],
    batches:[{mode:"vector", width:120, height:120, layers:[layer]}] } }]);
  const [first, second] = (await PDFDocument.load(new Uint8Array(data).buffer)).getPages();
  expect((first.node.lookup(key) as PDFArray).size()).toBe(2);
  expect((second.node.lookup(key) as PDFArray).size()).toBe(1);
  const before = first.node.Contents() as PDFArray;
  expect(before.size()).toBe(1);
  const after = second.node.Contents() as PDFArray;
  const ops = new TextDecoder().decode(decodePDFRawStream(after.lookup(after.size()-1) as PDFRawStream).decode());
  expect(ops).toMatch(/10 20 40 40 re[\s\S]+1 0 0 1 10 20 cm[\s\S]+ Do[\s\S]+15 35/);
});

test("editing text and a crop inside a shared form changes only the selected instance and build", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200,100]);
  const ctx = doc.context;
  const key = PDFName.of("XObject"), resources = PDFName.of("Resources");
  const data = new TextEncoder();
  const inline = "BT (Title) Tj ET BI /W 1 /H 1 /BPC 8 /CS /RGB ID abc EI";
  const form = ctx.flateStream(data.encode(inline), {Type:"XObject",Subtype:"Form",BBox:[0,0,1,1]});
  page.node.set(resources, ctx.obj({ XObject:ctx.obj({ Art:ctx.register(form) }) }));
  const body = "q /Art Do Q q 1 0 0 1 50 0 cm /Art Do Q";
  page.node.set(PDFName.of("Contents"), ctx.register(ctx.flateStream(data.encode(body))));
  const change = "2 0 0 1 -1 0 cm";
  const edits = { moves:[], images:[], forms:[undefined,{ moves:[{x:-4,y:1.5,em:16,rise:2}], images:[change], forms:[] }] };
  expect(editPageStream(doc, 0, {...edits, forms:edits.forms.slice(1)})).toBeUndefined();
  const patch = editPageStream(doc, 0, edits)!;
  expect(patch.forms).toHaveLength(1);
  const pdf = await saveAsset(new Blob([new Uint8Array(await doc.save())], {type:"application/pdf"}));
  const source = { pdf, pdfPage:1, pageCount:1 };
  const file = await exportPdf([source, {...source, contents:patch.bytes, forms:patch.forms}, source]);
  const result = await PDFDocument.load(new Uint8Array(file).buffer);
  const decode = (stream: unknown) => new TextDecoder().decode(decodePDFRawStream(stream as PDFRawStream).decode());
  for (const [i, copy] of result.getPages().entries()) {
    const objects = copy.node.Resources()!.lookup(key) as PDFDict;
    expect(decode(objects.lookup(PDFName.of("Art")))).toBe(inline);
    const replacement = objects.lookup(patch.forms[0].target);
    if (i === 1) {
      expect(decode(replacement)).toContain(change);
      expect(decode(replacement)).toContain("[250.0000000000] TJ 3.5000000000 Ts");
      expect(decode(copy.node.Contents())).toContain("q /Art Do Q");
      expect(decode(copy.node.Contents())).toContain(patch.forms[0].target + " Do");
    } else {
      expect(replacement).toBeUndefined();
      expect(decode(copy.node.Contents())).toBe(body);
    }
  }
});

import { editScene, emptyScene } from "../src/api/scene";
import { emptyAnimation } from "../src/api/animation";

test("editing an imported or dropped PDF leaves the reference page available for comparison", () => {
  for (const drop of [false, true]) {
    const scene = structuredClone(emptyScene);
    const src = "assets/chart.pdf";
    const box = { x: 0, y: 0, width: 100, height: 100 };
    const label = { ...box, id: "label", content: { kind: "text" as const, text: "Before" } };
    const page = { id: "page", items: [label] };
    editScene(scene, { type: "edit", payload: drop
      ? { type: "importPdf", src, pages: [{ ...page, pointer: { x: 50, y: 50 } }] }
      : { type: "importSlides", animation: structuredClone(emptyAnimation),
          pages: [{ ...box, ...page, pdf: src, name: null }] } });
    editScene(scene, { type: "edit", payload: { type: "setText", id: label.id, text: "After" } });
    expect(scene.objects.label.content).toEqual({ kind: "text", text: "After" });
    expect(label.content.text).toBe("Before");
  }
});

test("only a matching PDF font reference can stand in for the source face", () => {
  const original = globalThis.DOMMatrix;
  globalThis.DOMMatrix = PageMatrix as unknown as typeof DOMMatrix;
  try {
    const style = { ...defaultText, typography: { ...defaultType, font: "Chart" } };
    const label = { x: 0, y: 0, width: 80, height: 20, style, content: { kind: "text" as const, text: "12" } };
    const layout = { width: 100, height: 100, items: [label] };
    const item: Item = { ...label, kind: "object", id: "label", pdf: "assets/a.pdf", pdfIndex: 0 };
    for (const font of ["Chart", "pdf:assets/a.pdf#Chart", "pdf:assets/b.pdf#Chart", "pdf:assets/a.pdf#Other"]) {
      const appearance = { ...style, typography: { ...style.typography, font } };
      expect(!!pageTransform(layout, [{ ...item, style: appearance }])).toBe(
        font === "Chart" || font === "pdf:assets/a.pdf#Chart");
    }
  } finally {
    if (original) globalThis.DOMMatrix = original;
    else Reflect.deleteProperty(globalThis, "DOMMatrix");
  }
});
