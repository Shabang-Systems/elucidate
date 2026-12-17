import type { JSZip } from "../../../vendor/export/pptxgen.mjs";
import { child, first, type Parts } from "./xml";

const presentation = "http://schemas.openxmlformats.org/presentationml/2006/main";
const drawing = "http://schemas.openxmlformats.org/drawingml/2006/main";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function body(root: Element) {
  for (const shape of root.getElementsByTagNameNS("*", "sp")) {
    if (first(shape, "ph")?.getAttribute("type") === "body") return child(shape, "txBody");
  }
}

export function readNotes(root: Element) {
  const text = body(root);
  if (!text) return;
  const lines: string[] = [];
  for (const paragraph of text.children) {
    if (paragraph.localName !== "p") continue;
    let line = "";
    for (const run of paragraph.children) {
      if (run.localName === "br") line += "\n";
      else if (run.localName === "r" || run.localName === "fld") line += child(run, "t")?.textContent ?? "";
    }
    lines.push(line);
  }
  return lines.join("\n").replace(/\r\n?/g, "\n") || undefined;
}

async function relate(zip: JSZip, parts: Parts, key: string, type: string, target: string) {
  const path = key.replace(/[^/]+$/, "_rels/$&.rels");
  const links = zip.file(path) ? await parts.xml(path) : document.implementation.createDocument(
    "http://schemas.openxmlformats.org/package/2006/relationships", "Relationships").documentElement;
  const rel = links.ownerDocument.createElementNS(links.namespaceURI, "Relationship");
  rel.setAttribute("Id", "r" + crypto.randomUUID());
  rel.setAttribute("Type", office + "/" + type);
  rel.setAttribute("Target", "/" + target);
  links.append(rel);
  zip.file(path, new XMLSerializer().serializeToString(links));
}

// A notes page can contain a preview, a date, page numbers and custom artwork.
// Replace only the speaker's paragraphs, leaving all those other shapes alone.
export async function writeNotes(zip: JSZip, parts: Parts, key: string, notes: string) {
  let path = (await parts.relations(key, "notesSlide")).values().next().value;
  const xml = new XMLSerializer();
  if (!path) {
    if (!notes) return;
    path = "ppt/notesSlides/notesSlide-" + crypto.randomUUID() + ".xml";
    await relate(zip, parts, key, "notesSlide", path);
    await relate(zip, parts, path, "slide", key);
    const masters = await parts.relations("ppt/presentation.xml", "notesMaster");
    const master = masters.values().next().value;
    if (master) await relate(zip, parts, path, "notesMaster", master);
    const types = await parts.xml("[Content_Types].xml");
    const entry = types.ownerDocument.createElementNS(types.namespaceURI, "Override");
    entry.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml");
    entry.setAttribute("PartName", "/" + path);
    types.append(entry);
    zip.file("[Content_Types].xml", xml.serializeToString(types));
    zip.file(path, `<p:notes xmlns:p="${presentation}" xmlns:a="${drawing}"><p:cSld><p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name=""/><p:cNvSpPr/><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>
    </p:spTree></p:cSld></p:notes>`);
  }
  const root = await parts.xml(path);
  const doc = root.ownerDocument;
  let text = body(root);
  if (!text) {
    const tree = first(root, "spTree");
    if (!tree) throw new Error("invalid_notes");
    const id = Math.max(1, ...Array.from(tree.getElementsByTagNameNS("*", "cNvPr"), n => Number(n.getAttribute("id")))) + 1;
    const shape = new DOMParser().parseFromString(`<p:sp xmlns:p="${presentation}" xmlns:a="${drawing}">
      <p:nvSpPr><p:cNvPr id="${id}" name=""/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
      <p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/></p:txBody></p:sp>`, "application/xml").documentElement;
    tree.insertBefore(doc.importNode(shape, true), child(tree, "extLst") ?? null);
    text = body(root)!;
  }
  for (const p of Array.from(text.children)) if (p.localName === "p") p.remove();
  for (const line of notes.split(/\r\n?|\n/)) {
    const p = doc.createElementNS(drawing, "a:p");
    const run = doc.createElementNS(drawing, "a:r");
    const t = doc.createElementNS(drawing, "a:t");
    t.textContent = line;
    run.append(t);
    p.append(run);
    text.append(p);
  }
  zip.file(path, xml.serializeToString(root));
}
