import { pictureExtent, type TileSize } from "./tile-size";
import type { ImageCrop } from "../scene";
import type { JSZip } from "../../../vendor/export/pptxgen.mjs";
import { readAsset } from "../media/assets";
import { child, officeRelationships, type Parts } from "./xml";
import { property } from "./write-paint";
import type { SlidePatch } from "./write-slide";

export const supportedPicture = /\.(png|jpe?g|gif|bmp)$/i;

export function setPictureCrop(fill: Element, crop: ImageCrop) {
  const source = property(fill, "srcRect", ["blip"]);
  const target = child(child(fill, "stretch"), "fillRect");
  crop.forEach((edge, index) => {
    const key = "ltrb"[index];
    source.setAttribute(key, String(Math.round(edge * 100000)));
    // Import folds destination overhang into the crop. Positive margins
    // still position the picture within its original shape.
    if (target && parseFloat(target.getAttribute(key) ?? "0") < 0) target.removeAttribute(key);
  });
}

export function setPictureOpacity(image: Element, opacity: number) {
  const effects = Array.from(image.children).filter(n => n.localName === "alphaModFix");
  for (const extra of effects.slice(opacity === 1 ? 0 : 1)) image.removeChild(extra);
  if (opacity !== 1) property(image, "alphaModFix", []).setAttribute("amt", String(Math.round(opacity * 100000)));
}

// Media is shared across the presentation. Each slide owns its relationship IDs.
export class PictureParts {
  private types?: Element;
  private extents = new Map<string, TileSize>();
  private media = new Map<string, string>();
  constructor(private zip: JSZip, private parts: Parts) {}

  async attach(key: string, patch: SlidePatch) {
    const sources = new Set<string>();
    for (const insertion of patch.insertions ?? []) {
      const { content } = insertion.item;
      if (content.kind !== "image" || !supportedPicture.test(content.src)) continue;
      sources.add(content.src);
      if (!content.tile?.enabled) continue;
      if (!this.extents.has(content.src)) {
        this.extents.set(content.src, await pictureExtent(await readAsset(content.src)));
      }
      insertion.extent = this.extents.get(content.src);
    }
    const links = new Map<string, string>();
    if (!sources.size) return links;
    const path = key.replace(/[^/]+$/, "_rels/$&.rels");
    const rels = this.zip.file(path) ? await this.parts.xml(path) : document.implementation.createDocument(
      "http://schemas.openxmlformats.org/package/2006/relationships", "Relationships").documentElement;
    const used = new Set(Array.from(rels.children, node => node.getAttribute("Id")));
    let id = 1;
    for (const src of sources) {
      const file = await this.embed(src);
      while (used.has("rId" + id)) id++;
      const link = "rId" + id++;
      const rel = rels.ownerDocument.createElementNS(rels.namespaceURI, "Relationship");
      rel.setAttribute("Id", link);
      rel.setAttribute("Type", officeRelationships + "/image");
      rel.setAttribute("Target", "/" + file);
      rels.append(rel);
      links.set(src, link);
    }
    this.zip.file(path, new XMLSerializer().serializeToString(rels));
    return links;
  }

  finish() {
    if (this.types) this.zip.file("[Content_Types].xml", new XMLSerializer().serializeToString(this.types));
    return this.zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  }

  private async embed(src: string) {
    const saved = this.media.get(src);
    if (saved) return saved;
    const blob = await readAsset(src);
    const ext = blob.type.split("/")[1];
    if (!["png", "jpeg", "gif", "bmp"].includes(ext)) throw new Error("picture_type");
    const file = "ppt/media/" + crypto.randomUUID() + "." + ext;
    const types = this.types ??= await this.parts.xml("[Content_Types].xml");
    const entry = types.ownerDocument.createElementNS(types.namespaceURI, "Override");
    entry.setAttribute("ContentType", blob.type);
    entry.setAttribute("PartName", "/" + file);
    types.append(entry);
    this.zip.file(file, new Uint8Array(await blob.arrayBuffer()));
    this.media.set(src, file);
    return file;
  }
}
