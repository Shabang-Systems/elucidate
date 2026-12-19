import { child, first, relationship, type Parts } from "./xml";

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
      graphics.set(frame, {chart:await parts.xml(chart),split:split.has(first(frame,"cNvPr")?.getAttribute("id") ?? "")});
      continue;
    }
    const path = links.get(relationship(first(frame, "relIds"), "dm") ?? "");
    if (!path) continue;
    const model = await parts.xml(path);
    const drawing = links.get(first(model, "dataModelExt")?.getAttribute("relId") ?? "");
    if (!drawing) continue;
    const original = first(await parts.xml(drawing), "spTree");
    if (!original) continue;
    const tree = original.cloneNode(true) as Element;
    // Builds can refer either to a presentation shape or to the logical
    // node that supplies text to several shapes.
    const aliases = new Map<string,string[]>();
    for (const point of model.getElementsByTagNameNS("*", "pt")) {
      const shape = point.getAttribute("modelId");
      const source = child(point, "prSet")?.getAttribute("presAssocID");
      if (source && shape) {
        const ids = aliases.get(source) ?? [];
        ids.push(shape);
        aliases.set(source, ids);
      }
    }
    const bg = child(model, "bg");
    const extent = child(child(frame, "xfrm"), "ext");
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
    graphics.set(frame, {tree, aliases, links:await parts.relations(drawing)});
  }
  return graphics;
}
