import type { Addresses } from "./original";
import { emptyAnimation, type Animation, type Pose } from "../animation";
import type { Artwork } from "../media/pdf";
import type { Box, Scene } from "../scene";

export type Layer = Artwork & Pick<Pose, "stretch"> & { id: string; groups?: string[] };
export type Sheet = Box & { id: string; name: string | null; notes?: string; pdf?: string; background?: string; gradient?: Scene["slides"][string]["gradient"]; items: Layer[] };
export type SlideImport = { type: "importSlides"; pages: Sheet[]; animation: Animation };

export async function decodeDeck(file: File, scene: Scene, addresses: Addresses = {}): Promise<SlideImport> {
  const animation = structuredClone(emptyAnimation);
  let pages: Sheet[];
  if (/\.pdf$/i.test(file.name)) {
    const { decodePdf } = await import("../media/pdf");
    const { src, layouts } = await decodePdf(file);
    pages = layouts.map(({ width, height, items }) => {
      const group = crypto.randomUUID();
      return {
        id: crypto.randomUUID(), name: null, pdf: src, x: 0, y: 0, width, height,
        items: items.map(item => ({ ...item, id: crypto.randomUUID(), groups: items.length > 1 ? [group] : [] })),
      };
    });
  } else {
    const { decodePowerPoint } = await import("./powerpoint");
    pages = await decodePowerPoint(file, animation, addresses);
  }
  if (!pages.length) throw new Error("empty_deck");
  const left = scene.order.reduce((x, id) => Math.max(x, scene.slides[id].x + scene.slides[id].width + 120), 0);
  const columns = Math.ceil(Math.sqrt(pages.length));
  let x = left, y = 0, bottom = 0;
  for (const [index, page] of pages.entries()) {
    if (index && index % columns === 0) { x = left; y = bottom + 120; }
    page.x = x;
    page.y = y;
    x += page.width + 120;
    bottom = Math.max(bottom, y + page.height);
  }
  return { type: "importSlides", pages, animation };
}
