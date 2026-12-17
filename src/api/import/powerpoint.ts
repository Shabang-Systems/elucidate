import { readNotes } from "./notes";
import type { Addresses } from "./original";
import { JSZip } from "../../../vendor/export/pptxgen.mjs";
import type { Animation } from "../animation";
import { Parts, child, first, num } from "./xml";
import { Drawing } from "./drawing";
import { Palette } from "./paint";
import { pictureLayer, Pictures } from "./picture";
import { builds, connect, type Page } from "./timing";

export async function decodePowerPoint(file: File, data: Animation, addresses: Addresses) {
  if (file.size > 256*1024*1024) throw new Error("deck_size");
  const parts = new Parts(await JSZip.loadAsync(await file.arrayBuffer()));
  await Promise.all([document.fonts.load("16px Carlito"),document.fonts.load("bold 16px Carlito")]);
  const pictures = new Pictures(parts);
  const path = "ppt/presentation.xml";
  const presentation = await parts.xml(path), rels = await parts.relations(path);
  const size = first(presentation,"sldSz");
  const scale = 1920/num(size,"cx",12192000);
  const height = num(size,"cy",6858000)*scale;
  const stylePart = (await parts.relations(path, "tableStyles")).values().next().value;
  const tableStyles = stylePart && await parts.xml(stylePart);
  const pages: Page[] = [];
  for (const ref of first(presentation,"sldIdLst")?.children ?? []) {
    const key = rels.get(ref.getAttribute("r:id")!)!;
    const root = await parts.xml(key), links = await parts.relations(key);
    const layout = [...links.values()].find(k => k.includes("/slideLayouts/"))!;
    const layoutLinks = await parts.relations(layout);
    const master = [...layoutLinks.values()].find(k => k.includes("/slideMasters/"))!;
    const masterLinks = await parts.relations(master);
    const theme = [...masterLinks.values()].find(k => k.includes("/theme/"))!;
    const themeRoot = await parts.xml(theme), masterRoot = await parts.xml(master), layoutRoot = await parts.xml(layout);
    const palette = new Palette(themeRoot, masterRoot);
    const drawing = new Drawing(themeRoot,masterRoot,layoutRoot,palette,pictures,links,pages.length+1,tableStyles || undefined);
    const matrix = new DOMMatrix().scale(scale);
    const items: Page["sheet"]["items"] = [];
    // Hiding master shapes leaves the background fill visible.
    const surface = (part: Element, media: Map<string, string>) => {
      const bg = child(child(part, "cSld"), "bg");
      return bg && {bg, media};
    };
    const {bg, media} = surface(root, links) ?? surface(layoutRoot, layoutLinks)
      ?? surface(masterRoot, masterLinks) ?? {bg:undefined, media:links};
    const props = child(bg, "bgPr");
    const { fill: background, gradient } = palette.surface(props ?? child(bg, "bgRef"), "#FFFFFF");
    const fill = child(props, "blipFill");
    const image = fill && await pictureLayer(fill, {x:0,y:0,width:1920,height}, media, pictures);
    if (image) items.push({...image, id:crypto.randomUUID()});
    const showArtwork = (part: Element) => !["0", "false"].includes(part.getAttribute("showMasterSp") ?? "");
    if (showArtwork(root)) {
      if (showArtwork(layoutRoot)) items.push(...await drawing.inherit(master, masterRoot, masterLinks, matrix));
      items.push(...await drawing.inherit(layout, layoutRoot, layoutLinks, matrix));
    }
    for (const [i, layer] of items.entries()) {
      addresses[layer.id] = {part:key, shape:"", inherited:image && i === 0 ? "background" : true};
    }
    items.push(...await drawing.layers(first(root,"spTree")!,matrix));
    for (const [shape,layers] of drawing.targets) {
      for (const layer of layers) addresses[layer.id] ??= {part:key,shape,space:drawing.spaces.get(layer.id),cell:drawing.cells.get(layer.id)};
    }
    const notePart = (await parts.relations(key, "notesSlide")).values().next().value;
    const notes = notePart && readNotes(await parts.xml(notePart));
    const sheet = {id:crypto.randomUUID(),name:first(root,"cSld")?.getAttribute("name") || null,
      width:1920,height,x:0,y:0,items,background, ...(notes && { notes }), ...(gradient && { gradient })};
    const page = {sheet,drawing,transition:first(root,"transition")};
    addresses[sheet.id] = { part: key, shape: "", effects: builds(data, page, root) };
    if (pages.length) connect(data,pages[pages.length-1],page,pages.length);
    pages.push(page);
  }
  const last = pages[pages.length - 1];
  if (last?.transition?.hasAttribute("advTm")) {
    data.endDelays = { [last.sheet.id]: num(last.transition, "advTm")/1000 };
  }
  return pages.map(p => p.sheet);
}
