import { useEffect, useState } from "react";
import { blendsWithBackdrop } from "../../api/media/pdf-mask-layout";
import { verifyRasters } from "../../api/media/pdf-raster";
import type { Layout } from "../../api/media/pdf-layout";

// Share the same decoded image across the canvas, minimap, ghosts and playback.
// Hold it briefly on unmount so flipping sheets never starts another render.
export type PageRequest = { focused: boolean; images: [number, string][] };
type Page = { layout: Layout; url?: string };
type Entry = { ready: Promise<Page>; users: number; expiry?: number };
const cache = new Map<string, Entry>();

export function usePdfPages(sources: string, zoom: number | undefined) {
  const [pages, setPages] = useState(new Map<string, Page | null>());
  // The overview needs thumbnails. Bound aggregate memory on large decks.
  const resolution = zoom === undefined ? .125 : Math.min(4, Math.max(.25, Math.ceil(zoom * devicePixelRatio * 2)/2));
  useEffect(() => {
    const names: [string, PageRequest][] = JSON.parse(sources);
    const retained = new Set(names.map(([key]) => key));
    setPages((previous) =>
      Array.from(previous.keys()).every((key) => retained.has(key))
        ? previous
        : new Map([...previous].filter(([key]) => retained.has(key))),
    );
    if (!names.length) return;
    let active = true;
    const release = names.map(([key, { focused, images }]) => {
      const [src, number] = JSON.parse(key);
      const detail = focused ? resolution : resolution / 2;
      const id = key + detail;
      let entry = cache.get(id);
      if (!entry) {
        const ready = import("../../api/media/pdf").then(async ({ pdfSource }) => {
          const { page, layout } = await pdfSource(src, number);
          // A flattened bitmap cannot blend individual marks with the slide.
          if (layout.items.some((item, index) => blendsWithBackdrop(item.style, layout.masks.get(index))))
            return { layout, url: undefined };
          // Keep sharp stencil edges and knockout groups identical before and after edits.
          for (const layer of layout.masks.values())
            if (layer.isolation?.some(group => group.knockout) || layer.masks.some(mask => "path" in mask))
              return { layout, url: undefined };
          const scale = Math.min(
            detail * Math.min(1920 / layout.width, 1920 / layout.height),
            6144 / Math.max(layout.width, layout.height),
            Math.sqrt(16_777_216 / (layout.width * layout.height)),
          );
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          // The SVG fits the entire bitmap to the page. Map the fractional
          // viewport to that same integer extent so rounding adds no gutter.
          const transform = [canvas.width / viewport.width, 0, 0, canvas.height / viewport.height, 0, 0];
          let url: string | undefined;
          try {
            // The slide supplies the backdrop, just as it does for the editable layers.
            await page.render({ canvasContext: canvas.getContext("2d")!, viewport, transform, background: "transparent" }).promise;
            const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
            if (!blob) throw new Error("pdf_paint");
            url = URL.createObjectURL(blob);
            const image = new Image();
            image.src = url;
            await image.decode();
            return { layout, url };
          } catch (error) {
            // The page decoded successfully. Its editable objects can still paint.
            if (url) URL.revokeObjectURL(url);
            console.error(error);
            return { layout };
          } finally {
            canvas.width = canvas.height = 0;
          }
        });
        entry = { ready, users: 0 };
        cache.set(id, entry);
      }
      const held = entry;
      clearTimeout(held.expiry);
      held.users++;
      held.ready
        .then(async (page) => {
          if (active && page.url && images.length) await verifyRasters(page.layout, images);
          if (active) setPages(prev => new Map(prev).set(key, page));
        })
        .catch(error => {
          console.error(error);
          if (active) setPages(prev => new Map(prev).set(key, null));
        });
      return () => {
        if (--held.users === 0)
          held.expiry = window.setTimeout(() => {
            cache.delete(id);
            void held.ready.then(
              page => { if (page.url) URL.revokeObjectURL(page.url); },
              () => {},
            );
          }, cache.size > 12 ? 500 : 15000);
      };
    });
    return () => {
      active = false;
      release.forEach((drop) => drop());
    };
  }, [sources, resolution]);

  return pages;
}
