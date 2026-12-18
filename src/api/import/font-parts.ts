import type { JSZip } from "../../../vendor/export/pptxgen.mjs";
import { readAsset, saveAsset } from "../media/assets";
import { faceSlots, fontAsset, loadFontAsset } from "../media/font-assets";
import { fontPayload } from "../media/font-data";
import { fontReferences } from "../media/document-fonts";
import type { Scene } from "../scene";
import { presentationNode } from "./insert-shape";
import { child, officeRelationships, relationship, type Parts } from "./xml";

export async function readFontParts(parts: Parts, path: string, presentation: Element) {
  const fonts = new Map<string, string>();
  const list = child(presentation, "embeddedFontLst");
  if (!list) return fonts;
  const links = await parts.relations(path, "font");
  const saved = new Map<string, string>();
  for (const entry of list.children) {
    const name = child(entry, "font")?.getAttribute("typeface")?.trim();
    if (!name || /^Switzer/i.test(name) || /\p{Cc}/u.test(name)) continue;
    const paths = [];
    for (const slot of faceSlots) {
      const file = links.get(relationship(child(entry, slot), "id") ?? "");
      if (file && !saved.has(file)) {
        let blob: Blob;
        try { blob = await parts.part(file).async("blob"); }
        catch { saved.set(file, ""); paths.push(""); continue; }
        const valid = fontPayload(await blob.arrayBuffer());
        saved.set(file, valid ? await saveAsset(blob.slice(0, blob.size, "application/x-fontdata")) : "");
      }
      paths.push(file && saved.get(file));
    }
    const key = "font:" + paths.join(",") + "#" + name;
    if (new TextEncoder().encode(key).length > 1024) continue;
    const faces = await loadFontAsset(key);
    if (faces?.length) fonts.set(name.toLowerCase(), key);
  }
  return fonts;
}

// Generated presentations and edits to an archived one use the same parts.
export async function writeFontParts(zip: JSZip, parts: Parts, scene: Scene) {
  const keys = fontReferences(scene.objects, scene.animation).filter(key => key.startsWith("font:"));
  if (!keys.length) return;
  const path = await parts.presentation();
  const relPath = path.replace(/[^/]+$/, "_rels/$&.rels");
  const root = await parts.xml(path), rels = await parts.xml(relPath);
  const types = await parts.xml("[Content_Types].xml");
  const list = child(root, "embeddedFontLst") ?? presentationNode(root, "embeddedFontLst");
  const names = new Set(Array.from(list.children, e => child(e, "font")?.getAttribute("typeface")?.toLowerCase()));
  if (keys.every(key => names.has(fontAsset(key)!.name.toLowerCase()))) return;
  const later = Array.from(root.children).find(n => ["custShowLst","photoAlbum","custDataLst","kinsoku","defaultTextStyle","modifyVerifier","extLst"].includes(n.localName));
  if (later) root.insertBefore(list, later);
  const used = new Set(Array.from(rels.children, e => e.getAttribute("Id")));
  let id = 1;
  for (const key of keys) {
    const { name, paths } = fontAsset(key)!;
    if (names.has(name.toLowerCase())) continue;
    names.add(name.toLowerCase());
    const entry = presentationNode(list, "embeddedFont");
    presentationNode(entry, "font", { typeface: name });
    for (const [index, src] of paths.entries()) {
      if (!src) continue;
      const bytes = await (await readAsset(src)).arrayBuffer();
      if (!fontPayload(bytes)) throw new Error("invalid_asset");
      while (used.has("rId" + id) || zip.file("ppt/fonts/font" + id + ".fntdata")) id++;
      const target = "ppt/fonts/font" + id + ".fntdata";
      const link = "rId" + id++;
      zip.file(target, new Uint8Array(bytes));
      const rel = rels.ownerDocument.createElementNS(rels.namespaceURI, "Relationship");
      rel.setAttribute("Id", link);
      rel.setAttribute("Type", officeRelationships + "/font");
      rel.setAttribute("Target", "/" + target);
      rels.append(rel);
      presentationNode(entry, faceSlots[index]).setAttributeNS(officeRelationships, "r:id", link);
    }
  }
  root.setAttribute("embedTrueTypeFonts", "1");
  if (!Array.from(types.children).some(n => n.getAttribute("Extension") === "fntdata")) {
    const item = types.ownerDocument.createElementNS(types.namespaceURI, "Default");
    item.setAttribute("Extension", "fntdata");
    item.setAttribute("ContentType", "application/x-fontdata");
    types.prepend(item);
  }
  for (const [key, xml] of [[path,root],[relPath,rels],["[Content_Types].xml",types]] as const)
    zip.file(key, new XMLSerializer().serializeToString(xml));
}
