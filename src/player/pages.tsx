import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Provider } from "react-redux";
import type { Scene } from "../api/scene";
import { store } from "../api/store";
import { STRINGS } from "../assets/strings.js";
import { beginning } from "./sequence";
import { snapshot } from "./snapshot";
import { Stage } from "./stage";

async function* pages(deck: Scene, builds: boolean) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-2000px;top:0;width:1920px;height:1080px;pointer-events:none";
  document.body.append(host);
  const root = createRoot(host);
  try {
    for (const owner of deck.order) {
      const last = deck.animation?.sequences[owner]?.length ?? 0;
      for (let index = builds ? 0 : last; index <= last; index++) {
        const cue = { ...beginning(deck), owner, index };
        flushSync(() => root.render(<Provider store={store}><Stage deck={deck} cue={cue}/></Provider>));
        await document.fonts.ready;
        const deadline = performance.now() + 30000;
        do {
          await new Promise(requestAnimationFrame);
          if (performance.now() > deadline) throw new Error("asset_timeout");
        } while (host.querySelector("[data-asset-pending]"));
        if (host.querySelector("[data-asset-failed]")) throw new Error("asset_missing");
        yield await snapshot(host.querySelector("svg")!);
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
    for await (const page of pages(deck, builds)) {
      const art = await doc.embedPng(page);
      doc.addPage([960, 540]).drawImage(art, { width: 960, height: 540 });
    }
    return doc.save();
  }
  const { default: Presentation } = await import("../../vendor/export/pptxgen.mjs");
  const doc = new Presentation();
  doc.author = STRINGS.files.name;
  doc.layout = "LAYOUT_WIDE";
  for await (const data of pages(deck, builds)) {
    doc.addSlide().addImage({ data, x: 0, y: 0, w: 40 / 3, h: 7.5 });
  }
  return new Uint8Array(await doc.write({ outputType: "arraybuffer" }));
}
