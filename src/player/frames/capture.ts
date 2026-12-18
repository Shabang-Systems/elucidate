import { dataUrl } from "../../api/media/assets";
import { animatedPaint } from "../../api/morph/html";
import { sandboxHead, htmlSource } from "../../components/media/html";
import type { Artwork, Film } from "./film";

// Record the stage's vector output. Equal subtrees share one entry even across
// different slides. A player can jump to any frame without replaying its prefix.
export class FrameCapture {
  readonly film: Film = { nodes: [], clips: {}, images: [], pages: [] };
  private readonly ids = new Map<string, number>();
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

  record(node: Node): number {
    let art: Artwork;
    if (!(node instanceof Element)) art = node.textContent ?? "";
    else {
      const attrs: Record<string,string> = {};
      for (const {name, value} of node.attributes) {
        if (name === "srcdoc") continue;
        attrs[name] = name === "href" && /^(blob:|data:)/.test(value)
          ? "image/" + this.image(value) : value;
      }
      art = { tag: node.localName, svg: node instanceof SVGElement, attrs,
        children: Array.from(node.childNodes, child => this.record(child)) };
      if (node instanceof HTMLIFrameElement) {
        const page = sandboxHead + (htmlSource.get(node) ?? "");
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

  async finish(assets: Record<string,string>) {
    await Promise.all(this.pending);
    const names = new Map(Object.entries(assets).map(([name, url]) => [url, name]));
    this.film.images = this.film.images.map(url => names.get(url) ?? url);
    return this.film;
  }
}
