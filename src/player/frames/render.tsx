import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Provider } from "react-redux";
import { loadAssetFonts } from "../../api/media/document-fonts";
import { loadOfficeFonts } from "../../api/import/text-placement";
import type { Scene } from "../../api/scene";
import { configureStore } from "@reduxjs/toolkit";
import { publish, setDesk, studioReducer } from "../../api/cels/studio";
import { restoreScene, slidesReducer } from "../../api/slides";
import { Stage } from "../stage";
import { clipKey, filmCues, samples } from "./film";
import { FrameCapture } from "./capture";

export async function renderFilm(deck: Scene, assets: Record<string,string>) {
  await Promise.all([loadOfficeFonts(document.fonts), loadAssetFonts(deck)]);
  // Record one immutable deck, independent of editor selection, transient
  // style previews and edits made while a long export yields to the UI.
  const state = {
    slides: slidesReducer(undefined, restoreScene(deck)),
    studio: studioReducer(studioReducer(undefined, publish(deck)), setDesk({enabled: true})),
  };
  const store = configureStore({ reducer: () => state });
  const capture = new FrameCapture();
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;top:0;right:100%;pointer-events:none;visibility:hidden";
  document.body.append(host);
  const root = createRoot(host);
  let lastYield = performance.now();
  try {
    for (const cue of filmCues(deck)) {
      const { width, height } = deck.slides[cue.owner];
      host.style.width = width + "px";
      host.style.height = height + "px";
      const frames: number[] = [];
      capture.film.clips[clipKey(cue)] = frames;
      for (const progress of samples(cue)) {
        flushSync(() => root.render(<Provider store={store}>
          <Stage deck={deck} cue={cue} progress={progress}/>
        </Provider>));
        const deadline = performance.now() + 30000;
        while (host.querySelector("[data-asset-pending]")) {
          if (performance.now() > deadline) throw new Error("asset_timeout");
          await new Promise(requestAnimationFrame);
        }
        if (host.querySelector("[data-asset-failed]")) throw new Error("asset_missing");
        if (document.fonts.status === "loading") await document.fonts.ready;
        frames.push(capture.record(host.firstElementChild!));
        if (performance.now() - lastYield > 40) {
          await new Promise(resolve => setTimeout(resolve, 0));
          lastYield = performance.now();
        }
      }
    }
    return await capture.finish(assets);
  } finally {
    root.unmount();
    host.remove();
  }
}
