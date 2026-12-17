import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Provider } from "react-redux";
import { store } from "../../api/store";
import { equivalent } from "../../api/equivalent";
import { useDocumentFonts } from "../../api/media/document-fonts";
import Scene, { type Item } from "../../components/scene";
import { snapshot } from "../../player/snapshot";
import type { indexArtwork } from "./visibility";

type Capture = { items: Item[]; image: HTMLImageElement; fonts: ReturnType<typeof useDocumentFonts> };

// One off-screen renderer per document. Never read pixels or lay out a deck
// in a camera input handler. A failed capture leaves its live slide intact.
export function useSlideSnapshots(index: ReturnType<typeof indexArtwork> | null) {
  const fonts = useDocumentFonts();
  const cache = useRef(new Map<string, Capture>());
  const [revision, publish] = useState(0);
  const pages = useMemo(() => {
    const pages = new Map<string, Item[]>();
    for (const page of index?.items ?? []) {
      if (page.kind !== "slide") continue;
      const items = [page, ...index!.slides.get(page.id)!];
      const saved = cache.current.get(page.id);
      pages.set(page.id, saved?.fonts === fonts && equivalent(saved.items, items) ? saved.items : items);
    }
    return pages;
  }, [index, fonts]);

  useEffect(() => {
    if (!pages.size) return;
    for (const id of cache.current.keys()) if (!pages.has(id)) cache.current.delete(id);
    const queue = [...pages].filter(([id, items]) => cache.current.get(id)?.items !== items);
    if (!queue.length) return;
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;contain:strict";
    document.body.append(host);
    const root = createRoot(host);
    let stopped = false;
    const frame = () => new Promise(requestAnimationFrame);
    const render = async () => {
      for (const [id, items] of queue) {
        await frame();
        if (stopped) break;
        const { x,y,width,height } = items[0];
        const scale = 384 / Math.max(width,height);
        host.style.width = width+"px";
        host.style.height = height+"px";
        try {
          flushSync(() => root.render(<Provider store={store}>
            <svg width={width} height={height} viewBox={`${x} ${y} ${width} ${height}`}>
              <Scene items={items} ghost zoom={scale}/>
            </svg>
          </Provider>));
          await document.fonts.ready;
          const limit = performance.now() + 10000;
          while (!stopped && host.querySelector("[data-asset-pending]") && performance.now() < limit) await frame();
          if (stopped || host.querySelector("[data-asset-pending],[data-asset-failed]")) continue;
          const image = new Image();
          image.src = await snapshot(host.querySelector("svg")!, Math.round(width*scale), Math.round(height*scale));
          await image.decode();
          if (stopped) break;
          cache.current.set(id, { items, image, fonts });
          publish(n => n + 1);
        } catch (error) {
          if (!stopped) console.warn(error);
        }
      }
      if (!stopped) root.render(null);
    };
    void render();
    return () => {
      stopped = true;
      queueMicrotask(() => { root.unmount(); host.remove(); });
    };
  }, [pages, fonts]);

  return useMemo(() => {
    const ready = new Map<string,string>();
    for (const [id, items] of pages) {
      const saved = cache.current.get(id);
      if (saved?.items === items) ready.set(id, saved.image.src);
    }
    return ready;
  }, [pages, revision]);
}
