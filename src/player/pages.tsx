import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Provider } from "react-redux";
import type { Scene } from "../api/scene";
import { store } from "../api/store";
import { STRINGS } from "../assets/strings.js";
import { readAsset } from "../api/media/assets";
import { pageTransform } from "../api/media/pdf-layout";
import { playbackPose } from "./pose";
import { beginning } from "./sequence";
import { snapshot } from "./snapshot";
import { visibilityBuilds, writeBuilds } from "./powerpoint-builds";
import { editableSlide, type EditableSlide } from "./editable-slide";
import { presentationTimings, writeTransition } from "./powerpoint-transitions";
import { Stage } from "./stage";

async function* pages(deck: Scene, builds: boolean, vector: boolean) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-2000px;top:0;width:1920px;height:1080px;pointer-events:none";
  document.body.append(host);
  const root = createRoot(host);
  try {
    for (const owner of deck.order) {
      const last = deck.animation?.sequences[owner]?.length ?? 0;
      for (let index = builds ? 0 : last; index <= last; index++) {
        const cue = { ...beginning(deck), owner, index };
        const slide = deck.slides[owner];
        const { x, y, width, height } = slide;
        if (!vector) {
          const layers = playbackPose(deck, cue, owner)();
          const effects = !builds && last && deck.animation ? visibilityBuilds(deck.animation, owner) : undefined;
          const editable = editableSlide(layers, deck.slides[deck.order[0]], effects);
          if (editable) {
            yield { editable };
            continue;
          }
        }
        // A source page with its original members and placement can travel
        // through PDF export without flattening glyphs, profiles or vectors.
        if (vector && !slide.background && !slide.gradient && deck.objects[slide.children[0]]?.pdf) {
          const layers = playbackPose(deck, cue, owner)().slice(1);
          const { pdf, pdfPage = 1 } = layers[0] ?? {};
          if (pdf && layers.every(o => o.pdf === pdf && (o.pdfPage ?? 1) === pdfPage)) {
            const { pdfSource } = await import("../api/media/pdf");
            const { layout } = await pdfSource(pdf, pdfPage);
            const m = pageTransform(layout, layers);
            if (m && Math.abs(m.a-1)+Math.abs(m.b)+Math.abs(m.e-x)+Math.abs(m.f-y)+
                Math.abs(width-layout.width)+Math.abs(height-layout.height) < .001) {
              yield { pdf, pdfPage };
              continue;
            }
          }
        }
        host.style.height = 1920 * height / width + "px";
        flushSync(() => root.render(<Provider store={store}><Stage deck={deck} cue={cue}/></Provider>));
        await document.fonts.ready;
        const deadline = performance.now() + 30000;
        do {
          await new Promise(requestAnimationFrame);
          if (performance.now() > deadline) throw new Error("asset_timeout");
        } while (host.querySelector("[data-asset-pending]"));
        if (host.querySelector("[data-asset-failed]")) throw new Error("asset_missing");
        const scale = Math.min(1920/width, 1920/height);
        yield { width, height, data: await snapshot(host.querySelector("svg")!, Math.round(width*scale), Math.round(height*scale)) };
      }
    }
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function staticExport(deck: Scene, format: "pdf" | "pptx", builds: boolean) {
  if (format === "pdf") {
    const { PDFDocument } = await import("../../vendor/export/pdf-lib.mjs");
    const doc = await PDFDocument.create();
    // Copy each source in a single batch so shared fonts and images stay
    // shared. Insert in final page order after streaming the raster pages.
    const sources = new Map<string, { index: number; at: number }[]>();
    let at = 0;
    for await (const page of pages(deck, builds, true)) {
      if (page.pdf) {
        const batch = sources.get(page.pdf) ?? [];
        batch.push({ index: page.pdfPage - 1, at: at++ });
        sources.set(page.pdf, batch);
        continue;
      }
      at++;
      if (!page.data) throw new Error("empty_page");
      const art = await doc.embedPng(page.data);
      const {width,height} = page;
      doc.addPage([width,height]).drawImage(art, {width,height});
    }
    const originals = [];
    for (const [path, batch] of sources) {
      const original = await PDFDocument.load(await (await readAsset(path)).arrayBuffer());
      const copies = await doc.copyPages(original, batch.map(page => page.index));
      for (const [i, copy] of copies.entries()) originals.push({ at: batch[i].at, copy });
    }
    for (const { at, copy } of originals.sort((a, b) => a.at - b.at)) doc.insertPage(at, copy);
    return doc.save();
  }
  if (!builds) {
    const { originalPresentation } = await import("../api/import/original");
    const source = await originalPresentation(deck);
    if (source) return source;
  }
  const { default: Presentation, JSZip } = await import("../../vendor/export/pptxgen.mjs");
  const doc = new Presentation();
  doc.author = STRINGS.files.name;
  const first = deck.slides[deck.order[0]];
  const width = 40/3, height = width*first.height/first.width;
  doc.defineLayout({name:"deck",width,height});
  doc.layout = "deck";
  const patches = new Map<number, EditableSlide>();
  let index = 0;
  for await (const page of pages(deck, builds, false)) {
    const slide = doc.addSlide();
    index++;
    if (page.editable) {
      patches.set(index, page.editable);
      continue;
    }
    if (!page.data) throw new Error("empty_page");
    const scale = Math.min(width/page.width,height/page.height);
    const w = page.width*scale, h = page.height*scale;
    slide.addImage({ data: page.data, x: (width-w)/2, y: (height-h)/2, w, h });
  }
  const bytes = await doc.write({ outputType: "arraybuffer" });
  const timing = presentationTimings(deck, builds);
  if (!patches.size && !timing.pages.size) return new Uint8Array(bytes);
  const { PictureParts } = await import("../api/import/write-pictures");
  const { Parts } = await import("../api/import/xml");
  const { writeSlide } = await import("../api/import/write-slide");
  const zip = await JSZip.loadAsync(bytes);
  const parts = new Parts(zip);
  const pictures = new PictureParts(zip, parts);
  for (const number of new Set([...patches.keys(), ...timing.pages.keys()])) {
    const key = `ppt/slides/slide${number}.xml`;
    const root = await parts.xml(key);
    const editable = patches.get(number);
    if (editable) {
      const { patch, scale, builds } = editable;
      for (const addition of patch.insertions ?? []) {
        if (addition.key) addition.name = timing.names.get(addition.key);
      }
      const ids = new Map<string, number>();
      if (!writeSlide(root, patch, scale, await pictures.attach(key, patch), ids)) throw new Error("invalid_slide");
      if (builds?.length) writeBuilds(root, builds, ids);
    }
    const transition = timing.pages.get(number);
    if (transition) writeTransition(root, transition);
    zip.file(key, new XMLSerializer().serializeToString(root));
  }
  return pictures.finish();
}
