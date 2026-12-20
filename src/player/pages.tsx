import { waitForExportAssets } from "./export-assets";
import { loadAssetFonts } from "../api/media/document-fonts";
import { loadCarlito } from "../api/media/font-family";
import { pageInsertion } from "../api/import/page-field";
import { labeledShapes } from "./powerpoint-labels";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Provider } from "react-redux";
import { verifyRasters } from "../api/media/pdf-raster";
import type { Layout } from "../api/media/pdf-layout";
import type { Box, Scene } from "../api/scene";
import { store } from "../api/store";
import { STRINGS } from "../assets/strings.js";
import SceneLayer from "../components/scene";
import type { Batch } from "./pdf-batches";
import type { SourcePage } from "./pdf-overlay";
import { playbackPose } from "./pose";
import { beginning } from "./sequence";
import { snapshot } from "./snapshot";
import { writeBuilds } from "./powerpoint-builds";
import { editableBuilds, editableSlide, presentationLayers, type EditableSlide } from "./editable-slide";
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
        const { width, height } = slide;
        if (!vector) {
          const animated = !builds && last ? editableBuilds(deck, owner) : undefined;
          const editable = animated ?? editableSlide(presentationLayers(playbackPose(deck, cue, owner)()), deck.slides[deck.order[0]]);
          if (editable) {
            yield { editable, notes: slide.notes };
            continue;
          }
        }
        // A source page with its original members and placement can travel
        // through PDF export without flattening glyphs, profiles or vectors.
        let base: SourcePage | undefined;
        let layout: Layout | undefined;
        const layers = vector ? playbackPose(deck, cue, owner)() : undefined;
        const pdf = layers?.[1]?.pdf;
        if (layers && pdf) {
          const { pdfPages } = await import("../api/media/pdf");
          const { sourcePage } = await import("./pdf-overlay");
          const sources = await pdfPages(pdf);
          layout = sources[(layers[1].pdfPage ?? 1) - 1]?.layout;
          if (layout) await verifyRasters(layout, layers.flatMap(item =>
            item.pdf === pdf && item.pdfIndex !== undefined && item.content?.kind === "image"
              ? [[item.pdfIndex, item.content.src]] : []));
          base = sourcePage(layers, sources);
          if (!base) {
            const { editedSourcePage } = await import("./pdf-source-edits");
            base = await editedSourcePage(layers, sources);
          }
          if (base?.overlay) {
            const appearances = sources[base.pdfPage - 1].layout.appearances;
            if (appearances.length) {
              const { originalPdf, annotationForms } = await import("./pdf-original");
              const index = base.pdfPage - 1;
              base.overlay.annotations = await originalPdf(sources, pdf)
                .then(doc => annotationForms(doc, index, appearances)).catch(() => undefined);
              // A viewer-generated appearance has no reusable form. Render
              // the scene together so it cannot cover the user's additions.
              if (!base.overlay.annotations) base = undefined;
            }
          }
          if (base && !base.overlay) {
            yield base;
            continue;
          }
        }
        const render = async (overlay?: Batch, bounds?: Box) => {
          host.style.height = 1920 * height / width + "px";
          flushSync(() => root.render(<Provider store={store}>{overlay
            ? <svg className="size-full" viewBox={`0 0 ${width} ${height}`}><SceneLayer ghost zoom={1} items={overlay.layers}/></svg>
            : <Stage deck={deck} cue={cue}/>}</Provider>));
          await waitForExportAssets(host);
          const scale = Math.min(1920/width, 1920/height);
          return snapshot(host.querySelector("svg")!, Math.round(width*scale), Math.round(height*scale), undefined, bounds);
        };
        if (layers) {
          const { pdfBatches } = await import("./pdf-batches");
          const batches = base?.overlay?.batches ?? pdfBatches(layers, layout);
          if (batches) {
            for (const batch of batches) {
              if (batch.mode === "text") {
                const { preparePdfText } = await import("./pdf-text");
                if (!await preparePdfText(batch.layers[0])) batch.mode = "snapshot";
              }
              if (batch.mode === "snapshot") {
                // A flight or zoom needs the page edges even when the original
                // PDF or another batch already supplies the background.
                if (batch.layers[0]?.kind !== "slide" && batch.layers.some(item => item.reveal))
                  batch.layers.unshift({ id:owner, kind:"slide", x:0, y:0, width, height, opacity:0 });
                batch.bounds = {x:0,y:0,width,height};
                batch.data = await render(batch,batch.bounds);
              }
            }
            yield base ?? { width, height, batches };
            continue;
          }
        }
        yield { width, height, data: await render(), notes: slide.notes };
      }
    }
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function staticExport(deck: Scene, format: "pdf" | "pptx", builds: boolean) {
  await loadAssetFonts(deck);
  if (format === "pdf") {
    const { exportPdf } = await import("./pdf-pages");
    return exportPdf(pages(deck, builds, true));
  }
  await loadCarlito(document.fonts);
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
  const notes = new Map<number, string>();
  const patches = new Map<number, EditableSlide>();
  let index = 0;
  for await (const page of pages(deck, builds, false)) {
    const slide = doc.addSlide();
    index++;
    if ("pdf" in page) throw new Error("invalid_slide");
    if (page.notes) notes.set(index, page.notes);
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
  if (!notes.size && !patches.size && !timing.pages.size) return new Uint8Array(bytes);
  const { PictureParts } = await import("../api/import/write-pictures");
  const { Parts } = await import("../api/import/xml");
  const { writeSlide } = await import("../api/import/write-slide");
  const zip = await JSZip.loadAsync(bytes);
  const parts = new Parts(zip);
  const pictures = new PictureParts(zip, parts);
  if (notes.size) {
    const { writeNotes } = await import("../api/import/notes");
    for (const [number, text] of notes) await writeNotes(zip, parts, `ppt/slides/slide${number}.xml`, text);
  }
  for (const number of new Set([...patches.keys(), ...timing.pages.keys()])) {
    const key = `ppt/slides/slide${number}.xml`;
    const root = await parts.xml(key);
    const editable = patches.get(number);
    if (editable) {
      const { patch, scale, builds } = editable;
      for (const addition of patch.insertions ?? []) {
        if (!addition.key) continue;
        addition.name = timing.names.get(addition.key);
        Object.assign(addition, pageInsertion(deck, addition.key, addition.item, number));
      }
      if (builds && patch.insertions) patch.insertions = labeledShapes(patch.insertions, builds);
      // Generated shape numbers repeat on every page. Give unpaired layers
      // distinct Morph names so a matching stack index cannot invent a link.
      if (timing.pages.get(number)?.morph || timing.pages.get(number + 1)?.morph) {
        for (const addition of patch.insertions ?? []) {
          if (addition.key) addition.name ??= "!!" + addition.key;
        }
      }
      const ids = new Map<string, number>();
      if (!writeSlide(root, patch, scale, await pictures.attach(key, patch), ids)) throw new Error("invalid_slide");
      if (builds?.length) writeBuilds(root, builds, ids);
    }
    const transition = timing.pages.get(number);
    if (transition) writeTransition(root, transition);
    zip.file(key, new XMLSerializer().serializeToString(root));
  }
  const { writeFontParts } = await import("../api/import/font-parts");
  await writeFontParts(zip, parts, deck);
  return pictures.finish();
}
