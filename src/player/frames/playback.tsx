import { memo, useCallback, useContext, useId, useLayoutEffect, useRef } from "react";
import { alignLayers } from "./layers";
import type { Stage } from "../stage";
import { Recorded, clipKey, frameIndex, type Film } from "./film";

// Sandboxed pages have a fixed tree. Remember the original inline styles
// for each mounted body, including whether the style attribute was absent.
const pageElements = new WeakMap<HTMLElement, { node: Element; style: string | null }[]>();

// Reuse the displayed nodes. In particular an unchanged picture or HTML
// document keeps its decoded backing even when its parent moves every frame.
export function draw(parent: Element, slot: number, film: Film, id: number, prior: number | undefined, prefix: string) {
  if (id === prior) return;
  const art = film.nodes[id];
  const old = prior === undefined ? undefined : film.nodes[prior];
  const child = parent.childNodes[slot];
  const doc = parent.ownerDocument;
  if (typeof art === "string") {
    if (typeof old === "string") child.nodeValue = art;
    else if (child) child.replaceWith(doc.createTextNode(art));
    else parent.append(doc.createTextNode(art));
    return;
  }
  const prev = typeof old === "object" && old.tag === art.tag && old.svg === art.svg ? old : undefined;
  const node = prev ? child as Element : art.svg
    ? doc.createElementNS("http://www.w3.org/2000/svg", art.tag) : doc.createElement(art.tag);
  if (prev) for (const key in prev.attrs) if (!(key in art.attrs)) node.removeAttribute(key);
  for (const key in art.attrs) {
    const attribute = art.attrs[key];
    if (prev?.attrs[key] === attribute) continue;
    let value = typeof attribute === "number" ? film.values[attribute] : attribute;
    if (key === "id") value = prefix + value;
    else if (key === "href" && value.startsWith("image/")) {
      value = film.images[Number(value.slice(6))];
    } else if (key === "href" && value.startsWith("#")) value = "#" + prefix + value.slice(1);
    else if (value.includes("url(")) value = value.replace(/url\((["']?)#/g, "url($1#" + prefix);
    node.setAttribute(key, value);
  }
  if (!prev) {
    if (art.page !== undefined) node.setAttribute("sandbox", "allow-same-origin");
    if (child) child.replaceWith(node);
    else parent.append(node);
  }
  if (art.page !== undefined) {
    const page = (node as HTMLIFrameElement).contentDocument!;
    if (prev?.page !== art.page) {
      page.open();
      page.write(film.pages[art.page]);
      page.close();
    }
    const before = prev?.page === art.page ? prev.styles : undefined;
    if (art.styles || before) {
      let elements = pageElements.get(page.body);
      if (!elements) {
        elements = Array.from(page.body.querySelectorAll("*"), node => ({ node, style: node.getAttribute("style") }));
        pageElements.set(page.body, elements);
      }
      // Capture emits both lists in document order. Restore only the
      // elements that stopped moving, even on a jump between two clips.
      let cursor = 0;
      for (const [i] of before ?? []) {
        while (art.styles && cursor < art.styles.length && art.styles[cursor][0] < i) cursor++;
        if (art.styles?.[cursor]?.[0] === i || !elements[i]) continue;
        const { node, style } = elements[i];
        if (style === null) node.removeAttribute("style");
        else node.setAttribute("style", style);
      }
      for (const [i, style] of art.styles ?? []) elements[i]?.node.setAttribute("style", style);
    }
    return;
  }
  const previous = prev && art.tag === "svg"
    ? alignLayers(node, film, prev.children, art.children) : prev?.children;
  while (node.childNodes.length > art.children.length) node.lastChild!.remove();
  art.children.forEach((next, i) => draw(node, i, film, next, previous?.[i], prefix));
}

export const RecordedStage: typeof Stage = memo(function RecordedStage({ deck, cue, progress = 1 }) {
  const projector = useContext(Recorded)!;
  const frames = projector.film.clips[clipKey(cue)];
  const target = deck.slides[cue.owner];
  const route = cue.delay && cue.link && deck.animation?.slideLinks?.[cue.link];
  const opening = route ? deck.slides[route.from] : target;
  const screen = useRef<HTMLDivElement>(null);
  const prior = useRef<number>(undefined);
  const prefix = useId().replace(/:/g, "") + "-";
  // The viewport belongs to the screen, independent of the playing clip.
  // ResizeObserver supplies its dimensions before paint, including in a popup.
  const viewport = useRef<DOMRectReadOnly>(undefined);
  const page = useRef<typeof target>(undefined);
  const fit = useCallback(() => {
    const box = viewport.current;
    if (!box || !page.current) return;
    const { width, height } = page.current;
    const scale = Math.min(box.width / width, box.height / height);
    const host = screen.current!;
    host.style.width = width + "px";
    host.style.height = height + "px";
    host.style.transform = "translate(-50%,-50%) scale(" + scale + ")";
  }, []);
  useLayoutEffect(() => {
    const box = screen.current!.parentElement!;
    const view = box.ownerDocument.defaultView!;
    const resize = new view.ResizeObserver(([entry]) => {
      viewport.current = entry.contentRect;
      fit();
    });
    resize.observe(box);
    return () => resize.disconnect();
  }, [fit]);
  useLayoutEffect(() => {
    const host = screen.current!;
    const show = (fraction: number) => {
      const index = frameIndex(frames.length, fraction);
      // A delayed cut may hold a page with a different aspect ratio.
      const surface = index === 0 && frames.length > 1 ? opening : target;
      if (page.current?.width !== surface.width || page.current.height !== surface.height) {
        page.current = surface;
        fit();
      }
      const frame = frames[index];
      draw(host, 0, projector.film, frame, prior.current, prefix);
      prior.current = frame;
    };
    // A presenter can join while the audience is partway through this clip.
    show(progress < 1 && frames.length > 1 ? projector.frame / (frames.length - 1) : progress);
    // The cover, next slide and navigation thumbnails always stay settled.
    if (progress < 1) projector.screens.add(show);
    return () => {
      projector.screens.delete(show);
    };
  }, [projector, frames, progress, prefix, opening, target, fit]);
  return <div className="relative size-full overflow-hidden">
    <div ref={screen} className="absolute left-1/2 top-1/2"/>
  </div>;
});
