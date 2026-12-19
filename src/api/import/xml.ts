import { JSZip } from "../../../vendor/export/pptxgen.mjs";

export const officeRelationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const timingNamespace = "http://schemas.microsoft.com/office/powerpoint/2010/main";

export function relationship(node: Element | undefined, name: "id" | "embed" | "dm" | "lo" | "cs") {
  return node?.getAttributeNS(officeRelationships, name)
    ?? node?.getAttributeNS("http://purl.oclc.org/ooxml/officeDocument/relationships", name);
}

export function child(node: Element | undefined, tag: string) {
  return node && Array.from(node.children).find(c => c.localName === tag);
}

export function first(node: Element | undefined, tag: string): Element | undefined {
  return node?.getElementsByTagNameNS("*", tag)[0];
}

export function num(node: Element | undefined, attr: string, fallback = 0, namespace?: string) {
  const value = namespace ? node?.getAttributeNS(namespace, attr) : node?.getAttribute(attr);
  return value && Number.isFinite(Number(value)) ? Number(value) : fallback;
}

export function percentage(node: Element | undefined, attr: string, fallback = 0) {
  const value = node?.getAttribute(attr);
  if (!value) return fallback;
  const percent = value.endsWith("%");
  const number = Number(percent ? value.slice(0,-1) : value);
  return Number.isFinite(number) ? number / (percent ? 100 : 100000) : fallback;
}

// Resolve internal package parts only. Hyperlinks and external image targets
// never enter the asset loader.
export class Parts {
  private budget: { remaining: number };
  private documents = new Map<string, Element>();
  constructor(private zip: JSZip, parent?: Parts) {
    this.budget = parent?.budget ?? { remaining: 256 * 1024 * 1024 };
  }
  part(key: string) {
    const entry = this.zip.file(key);
    const size = entry?._data?.uncompressedSize ?? 0;
    if (!entry || size > this.budget.remaining) throw new Error("invalid_part");
    this.budget.remaining -= size;
    return entry;
  }
  async xml(key: string) {
    const cached = this.documents.get(key);
    if (cached) return cached;
    const text = await this.part(key).async("string");
    if (text.includes("<!DOCTYPE")) throw new Error("invalid_xml");
    const root = new DOMParser().parseFromString(text, "application/xml").documentElement;
    if (root.localName === "parsererror" || first(root, "parsererror")) throw new Error("invalid_xml");
    this.documents.set(key, root);
    return root;
  }
  async presentation() {
    return await this.related("", "officeDocument") ?? "ppt/presentation.xml";
  }
  async related(key: string, type: string) {
    return (await this.relations(key, type)).values().next().value;
  }
  async relations(key: string, type?: string) {
    const path = key ? key.replace(/[^/]+$/, "_rels/$&.rels") : "_rels/.rels";
    const links = new Map<string, string>();
    if (!this.zip.file(path)) return links;
    for (const rel of (await this.xml(path)).children) {
      if (type && !rel.getAttribute("Type")?.endsWith("/" + type)) continue;
      const target = rel.getAttribute("Target");
      if (!target || rel.getAttribute("TargetMode") === "External") continue;
      const url = new URL(target, "https://package.invalid/" + key);
      if (url.origin !== "https://package.invalid") continue;
      // Some producers keep the escaped URI as the ZIP entry name.
      const part = url.pathname.slice(1);
      links.set(rel.getAttribute("Id")!, part.includes("%") && !this.zip.file(part) ? decodeURIComponent(part) : part);
    }
    return links;
  }
}
