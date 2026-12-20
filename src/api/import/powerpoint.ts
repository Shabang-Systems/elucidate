import { readFontParts } from "./font-parts";
import { loadCarlito } from "../media/font-family";
import { readNotes } from "./notes";
import type { Addresses } from "./original";
import { JSZip } from "../../../vendor/export/pptxgen.mjs";
import type { Animation } from "../animation";
import { Parts, child, first, num, relationship } from "./xml";
import { readGraphics } from "./graphics";
import { Drawing } from "./drawing";
import { Palette } from "./paint";
import { pictureLayer, Pictures } from "./picture";
import { builds, connect, type Page } from "./timing";

export async function decodePowerPoint(file: File, data: Animation, addresses: Addresses) {
  if (file.size > 256*1024*1024) throw new Error("deck_size");
  const parts = new Parts(await JSZip.loadAsync(await file.arrayBuffer()));
  await loadCarlito(document.fonts);
  const path = await parts.presentation();
  const presentation = await parts.xml(path), rels = await parts.relations(path);
  const fonts = await readFontParts(parts, path, presentation);
  const pictures = new Pictures(parts, fonts);
  const size = first(presentation,"sldSz");
  const scale = 1920/num(size,"cx",12192000);
  const height = num(size,"cy",6858000)*scale;
  const stylePart = await parts.related(path, "tableStyles");
  const tableStyles = stylePart && await parts.xml(stylePart);
  const pages: Page[] = [];
  let last: Page | undefined;
  for (const ref of first(presentation,"sldIdLst")?.children ?? []) {
    const key = rels.get(relationship(ref, "id") ?? "");
    if (!key) throw new Error("invalid_part");
    const root = await parts.xml(key), links = await parts.relations(key);
    const layout = await parts.related(key, "slideLayout");
    const master = layout && await parts.related(layout, "slideMaster");
    const theme = master && await parts.related(master, "theme");
    if (!layout || !master || !theme) throw new Error("invalid_part");
    const layoutLinks = await parts.relations(layout);
    const masterLinks = await parts.relations(master);
    const themeRoot = await parts.xml(theme), masterRoot = await parts.xml(master), layoutRoot = await parts.xml(layout);
    const palette = new Palette(themeRoot, masterRoot, fonts, layoutRoot, root);
    const drawing = new Drawing(themeRoot,masterRoot,layoutRoot,palette,pictures,links,pages.length+1,
      tableStyles || undefined, false, child(presentation, "defaultTextStyle"), await readGraphics(root, links, parts));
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
    const { fill: background, gradient } = palette.surface(props, "#FFFFFF", child(bg, "bgRef"));
    const fill = child(props, "blipFill");
    const bounds = {x:0,y:0,width:1920,height};
    const vectors = fill && await pictures.vectors(fill, bounds, media);
    if (vectors) {
      const groups = vectors.length > 1 ? [crypto.randomUUID()] : [];
      for (const layer of vectors) items.push({ ...layer, groups, id:crypto.randomUUID() });
    }
    const image = fill && !vectors ? await pictureLayer(fill, bounds, media, pictures, undefined, scale) : undefined;
    if (image) items.push({...image, id:crypto.randomUUID()});
    const showArtwork = (part: Element) => !["0", "false"].includes(part.getAttribute("showMasterSp") ?? "");
    if (showArtwork(root)) {
      if (showArtwork(layoutRoot)) items.push(...await drawing.inherit(master, masterRoot, masterLinks, matrix, parts));
      items.push(...await drawing.inherit(layout, layoutRoot, layoutLinks, matrix, parts));
    }
    for (const [i, layer] of items.entries()) {
      addresses[layer.id] = {part:key, shape:"", inherited:image && i === 0 ? "background" : true};
    }
    items.push(...await drawing.layers(first(root,"spTree")!,matrix));
    for (const [shape,layers] of drawing.targets) {
      for (const layer of layers) addresses[layer.id] ??= {part:key,shape,space:drawing.spaces.get(layer.id),cell:drawing.cells.get(layer.id)};
    }
    const notePart = await parts.related(key, "notesSlide");
    const notes = notePart && readNotes(await parts.xml(notePart));
    const sheet = {id:crypto.randomUUID(),name:first(root,"cSld")?.getAttribute("name") || null,
      width:1920,height,x:0,y:0,items,background, ...(notes && { notes }), ...(gradient && { gradient })};
    const [transition, ...alternatives] = Array.from(root.getElementsByTagNameNS("*", "transition"));
    const page = {sheet, drawing, transition, alternatives};
    addresses[sheet.id] = { part: key, shape: "", effects: builds(data, page, root) };
    pages.push(page);
    // Keep hidden slides in the outline, but take both Morph endpoints
    // and the advance clock from consecutive slides in the actual show.
    if (["0", "false", "off"].includes(root.getAttribute("show") ?? "")) continue;
    if (last) connect(data, last, page, pages.length - 1);
    else if (pages.length > 1) data.start = sheet.id;
    last = page;
  }
  // With no connectors the player would otherwise follow outline order.
  if (last && !Object.keys(data.slideLinks ?? {}).length && last !== pages[pages.length - 1]) data.ends = [last.sheet.id];
  if (last?.transition?.hasAttribute("advTm")) {
    data.endDelays = { [last.sheet.id]: num(last.transition, "advTm")/1000 };
  }
  return pages.map(p => p.sheet);
}
