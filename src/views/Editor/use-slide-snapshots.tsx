import { useEffect, useMemo, useRef, useState } from "react";
import { cachedPreview } from "./snapshot-cache";
import { createCapture } from "../../components/capture";
import { useAppSelector } from "../../api/store";
import type { Item } from "../../components/scene";
import { equivalent } from "../../api/equivalent";
import { useDocumentFonts } from "../../api/media/document-fonts";
import type { indexArtwork } from "./visibility";

type Capture = { items: Item[]; image: HTMLImageElement; fonts: ReturnType<typeof useDocumentFonts> };

// One off-screen renderer per document. Never read pixels or lay out a deck
// in a camera input handler. A failed capture leaves its live slide intact.
export function useSlideSnapshots(index: ReturnType<typeof indexArtwork> | null) {
  const path = useAppSelector(state => state.workspace.path);
  const [warming, setWarming] = useState(false);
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
    if (!pages.size) { setWarming(false); return; }
    for (const id of cache.current.keys()) if (!pages.has(id)) cache.current.delete(id);
    const queue = [...pages].filter(([id, items]) => cache.current.get(id)?.items !== items);
    const cold = queue.length >= 12 && !cache.current.size;
    const spinner = cold ? setTimeout(() => setWarming(true), 180) : undefined;
    if (!cold) setWarming(false);
    if (!queue.length) return;
    const images = new Map<string,string>();
    const capture = createCapture();
    let stopped = false;
    const render = async () => {
      const keys = [...fonts.keys()];
      const pending = queue.map(([id,items]) => path
        ? cachedPreview(path,id,[items,keys]).catch(() => undefined) : undefined);
      for (const [i,[id,items]] of queue.entries()) {
        const disk = await pending[i];
        if (stopped) break;
        try {
          const page = items[0];
          const image = new Image();
          if (disk?.src) image.src = disk.src;
          else {
            await new Promise(requestAnimationFrame);
            if (stopped) break;
            image.src = await capture.render(items,page,384 / Math.max(page.width,page.height),images);
          }
          await image.decode();
          if (stopped) break;
          cache.current.set(id, { items, image, fonts });
          if (!disk?.src) disk?.save(image.src);
          if (!disk?.src && i % 4 === 3) publish(n => n + 1);
        } catch (error) {
          if (!stopped) console.warn(error);
        }
      }
      if (!stopped) {
        clearTimeout(spinner);
        setWarming(false);
        publish(n => n + 1);
        capture.dispose();
      }
    };
    void render();
    return () => {
      clearTimeout(spinner);
      stopped = true;
      capture.dispose();
    };
  }, [pages, fonts, path]);

  const snapshots = useMemo(() => {
    const ready = new Map<string,HTMLImageElement>();
    for (const [id, items] of pages) {
      const saved = cache.current.get(id);
      if (saved?.items === items) ready.set(id, saved.image);
    }
    return ready;
  }, [pages, revision]);
  const urls = useMemo(() => new Map([...snapshots].map(([id,image]) => [id,image.src])), [snapshots]);
  return { snapshots: urls, images:snapshots, warming };
}
