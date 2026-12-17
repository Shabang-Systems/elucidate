import { JSZip } from "../../../vendor/export/pptxgen.mjs";

export function child(node: Element | undefined, tag: string) {
  return node && Array.from(node.children).find(c => c.localName === tag);
}

export function first(node: Element | undefined, tag: string): Element | undefined {
  return node?.getElementsByTagNameNS("*", tag)[0];
}

export function num(node: Element | undefined, attr: string, fallback = 0) {
  const value = node?.getAttribute(attr);
  return value && Number.isFinite(Number(value)) ? Number(value) : fallback;
}

// Resolve internal package parts only. Hyperlinks and external image targets
// never enter the asset loader.
export class Parts {
  private remaining = 256 * 1024 * 1024;
  private documents = new Map<string, Element>();
  constructor(private zip: JSZip) {}
  part(key: string) {
    const entry = this.zip.file(key);
    if (!entry || (this.remaining -= entry._data?.uncompressedSize ?? 0) < 0) throw new Error("invalid_part");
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
  async relations(key: string, type?: string) {
    const path = key.replace(/[^/]+$/, "_rels/$&.rels");
    const links = new Map<string, string>();
    if (!this.zip.file(path)) return links;
    for (const rel of (await this.xml(path)).children) {
      if (type && !rel.getAttribute("Type")?.endsWith("/" + type)) continue;
      const target = rel.getAttribute("Target");
      if (!target || rel.getAttribute("TargetMode") === "External") continue;
      const url = new URL(target, "https://package.invalid/" + key);
      if (url.origin === "https://package.invalid") links.set(rel.getAttribute("Id")!, decodeURIComponent(url.pathname.slice(1)));
    }
    return links;
  }
}
