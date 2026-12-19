import { diagramTree } from "./diagram";
import { JSZip } from "../../../vendor/export/pptxgen.mjs";
import { chartWithWorkbook } from "./chart-workbook";
import { child, first, relationship, Parts } from "./xml";

export type Graphic = { chart: Element; split:boolean } | { tree: Element; aliases: Map<string,string[]>; links: Map<string,string> };

// The diagram model names its saved drawing using a relationship on the
// enclosing slide or layout. Pictures inside that drawing have their own IDs.
export async function readGraphics(source: Element, links: Map<string,string>, parts: Pick<Parts, "xml" | "relations">) {
  const graphics = new Map<Element, Graphic>();
  const split = new Set<string>();
  for (const target of source.getElementsByTagNameNS("*","spTgt")) {
    const member = child(child(target,"graphicEl"),"chart");
    if (Number(member?.getAttribute("categoryIdx") ?? -1) >= 0) split.add(target.getAttribute("spid") ?? "");
  }
  for (const frame of source.getElementsByTagNameNS("*", "graphicFrame")) {
    const chart = links.get(relationship(first(frame, "chart"), "id") ?? "");
    if (chart) {
      let root = await parts.xml(chart);
      const external = relationship(first(root,"externalData"),"id");
      if (external && parts instanceof Parts && ["numRef","strRef"].some(tag =>
        Array.from(root.getElementsByTagNameNS("*",tag)).some(ref => !first(ref,"pt")))) {
        try {
          const path = (await parts.relations(chart,"package")).get(external);
          if (path && /\.xls[xm]$/i.test(path)) {
            const file = await parts.part(path).async("blob");
            const book = new Parts(await JSZip.loadAsync(await file.arrayBuffer()), parts);
            root = await chartWithWorkbook(root, book);
          }
        } catch {
          // A broken optional attachment must not discard usable chart data.
        }
      }
      graphics.set(frame, {chart:root,split:split.has(first(frame,"cNvPr")?.getAttribute("id") ?? "")});
      continue;
    }
    const refs = first(frame, "relIds");
    const path = links.get(relationship(refs, "dm") ?? "");
    if (!path) continue;
    const model = await parts.xml(path);
    const drawing = links.get(first(model, "dataModelExt")?.getAttribute("relId") ?? "");
    const original = drawing ? first(await parts.xml(drawing), "spTree") : undefined;
    const cached = original && Array.from(original.children).some(c => ["sp","pic","grpSp","cxnSp"].includes(c.localName));
    const extent = child(child(frame, "xfrm"), "ext");
    let tree: Element;
    if (cached) tree = original.cloneNode(true) as Element;
    else {
      if (!extent) continue;
      const layout = links.get(relationship(refs,"lo") ?? "");
      const colors = links.get(relationship(refs,"cs") ?? "");
      tree = diagramTree(model,extent,layout ? await parts.xml(layout) : undefined,colors ? await parts.xml(colors) : undefined);
    }
    // Builds can refer either to a presentation shape or to the logical
    // node that supplies text to several shapes.
    const aliases = new Map<string,string[]>();
    const generated = new Set(cached ? [] : Array.from(tree.children,c=>c.getAttribute("modelId")));
    const indirect = new Map<string,string>();
    for (const point of model.getElementsByTagNameNS("*", "pt")) {
      const shape = point.getAttribute("modelId");
      const source = child(point, "prSet")?.getAttribute("presAssocID");
      if (source && shape) {
        if (!cached && !generated.has(shape)) {
          indirect.set(shape,source);
          continue;
        }
        const ids = aliases.get(source) ?? (generated.has(source) ? [source] : []);
        ids.push(shape);
        aliases.set(source, ids);
      }
    }
    // Resolve container references after collecting the individual pictures
    // and captions. A build can address either part or the whole entry.
    for (const [shape,source] of indirect) aliases.set(shape,aliases.get(source) ?? [source]);
    const bg = child(model, "bg");
    if (bg?.children.length && extent) {
      const shape = tree.ownerDocument.createElementNS(tree.namespaceURI, "sp");
      const meta = tree.ownerDocument.createElementNS(tree.namespaceURI, "cNvPr");
      meta.setAttribute("id", "background");
      const props = tree.ownerDocument.createElementNS(tree.namespaceURI, "spPr");
      const transform = tree.ownerDocument.createElementNS(tree.namespaceURI, "xfrm");
      transform.append(extent.cloneNode(true));
      props.append(transform);
      for (const fill of bg.children) props.append(fill.cloneNode(true));
      shape.append(meta);
      shape.append(props);
      tree.insertBefore(shape, tree.firstElementChild);
    }
    graphics.set(frame, {tree, aliases, links:await parts.relations(cached && drawing ? drawing : path)});
  }
  return graphics;
}
