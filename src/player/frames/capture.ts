import { dataUrl } from "../../api/media/assets";
import { animatedPaint } from "../../api/morph/html";
import { playbackHead, htmlSource } from "../../components/media/html-source";
import { fontFiles } from "../../api/media/font-assets";
import type { Artwork, Film, FrameAttributes } from "./film";

const carlito = import.meta.glob<string>("../../../vendor/carlito/*.woff2", {
  query: "?inline", import: "default", eager: true,
});

// Record the stage's vector output. Equal subtrees share one entry even across
// different slides. A player can jump to any frame without replaying its prefix.
export class FrameCapture {
  readonly film: Film = { nodes: [], values: [], clips: {}, images: [], pages: [] };
  private readonly values = new Map<string, number>();
  private readonly ids = new Map<string, number>();
  private readonly families = new Set<string>();
  private readonly urls = new Map<string, number>();
  private readonly pending: Promise<void>[] = [];

  private image(url: string) {
    const known = this.urls.get(url);
    if (known !== undefined) return known;
    const index = this.film.images.push(url) - 1;
    this.urls.set(url, index);
    if (url.startsWith("blob:")) {
      this.pending.push(fetch(url).then(r => r.blob()).then(dataUrl).then(value => {
        this.film.images[index] = value;
      }));
    }
    return index;
  }

  record(node: Node, outlined = false): number {
    let art: Artwork;
    if (!(node instanceof Element)) art = node.textContent ?? "";
    else {
      const attrs: FrameAttributes = {};
      for (const {name, value} of node.attributes) {
        if (name === "srcdoc") continue;
        if ((name === "d" || name === "style") && value.length >= 64) {
          const index = this.values.get(value) ?? this.values.size;
          this.values.set(value, index);
          attrs[name] = index;
          continue;
        }
        attrs[name] = name === "href" && /^(blob:|data:)/.test(value)
          ? "image/" + this.image(value) : value;
      }
      // Outlined PDF glyphs retain a transparent copy for text selection.
      outlined ||= node.localName === "foreignObject" && attrs.opacity === "0";
      if (!outlined && attrs.style !== undefined && (node instanceof HTMLElement || node instanceof SVGElement)) {
        for (const name of node.style.fontFamily.split(",")) this.families.add(name.trim().replace(/^["']|["']$/g, ""));
      }
      art = { tag: node.localName, svg: node instanceof SVGElement, attrs,
        children: Array.from(node.childNodes, child => this.record(child, outlined)) };
      if (node instanceof HTMLIFrameElement) {
        const page = playbackHead + (htmlSource.get(node) ?? "");
        const known = this.film.pages.indexOf(page);
        art.page = known >= 0 ? known : this.film.pages.push(page) - 1;
        // Web Animations paint is absent from HTML serialization. Store the
        // projected box and resolved paint for each moving element instead.
        const doc = node.contentDocument;
        if (doc?.body) {
          const styles: [number,string][] = [];
          doc.body.querySelectorAll<HTMLElement>("*").forEach((element, i) => {
            if (!element.getAnimations().length) return;
            const computed = doc.defaultView!.getComputedStyle(element);
            const copy = doc.createElement("div").style;
            copy.cssText = element.style.cssText;
            for (const key of animatedPaint) copy[key] = computed[key];
            styles.push([i, copy.cssText]);
          });
          if (styles.length) art.styles = styles;
        }
      }
    }
    const key = JSON.stringify(art);
    const id = this.ids.get(key);
    if (id !== undefined) return id;
    const index = this.film.nodes.push(art) - 1;
    this.ids.set(key, index);
    return index;
  }

  async finish() {
    // Preserve the exact subset names used by captured text, including
    // edited PDF labels. Playback never has to reopen a source document.
    for (const face of document.fonts) {
      if (!this.families.has(face.family)) continue;
      const file = face.family === "Carlito"
        ? carlito[`../../../vendor/carlito/carlito-${face.weight}-${face.style}.woff2`]
        : fontFiles.get(face);
      if (!file) continue;
      const url = typeof file === "string" ? file : await dataUrl(file);
      const { family, weight, style } = face;
      (this.film.fonts ??= []).push({ family, weight, style, url });
    }
    this.film.values = Array.from(this.values.keys());
    await Promise.all(this.pending);
    return this.film;
  }
}
