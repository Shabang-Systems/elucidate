import { waitForExportAssets } from "../export-assets";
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
import { recordedDeck } from "../sequence";
import { FrameCapture } from "./capture";

export async function renderFilm(deck: Scene) {
  await Promise.all([loadOfficeFonts(document.fonts), loadAssetFonts(deck)]);
  // Record one immutable deck, independent of editor selection, transient
  // style previews and edits made while a long export yields to the UI.
  const state = {
    slides: slidesReducer(undefined, restoreScene(deck)),
    studio: studioReducer(studioReducer(undefined, publish(deck)), setDesk({enabled: true})),
  };
  const store = configureStore({ reducer: () => state });
  const playback = recordedDeck(deck);
  const capture = new FrameCapture();
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;top:0;right:100%;pointer-events:none;visibility:hidden";
  document.body.append(host);
  const root = createRoot(host);
  let lastYield = performance.now();
  try {
    for (const cue of filmCues(playback)) {
      const { width, height } = deck.slides[cue.owner];
      host.style.width = width + "px";
      host.style.height = height + "px";
      const frames: number[] = [];
      capture.film.clips[clipKey(cue)] = frames;
      for (const progress of samples(cue)) {
        flushSync(() => root.render(<Provider store={store}>
          <Stage deck={deck} cue={cue} progress={progress}/>
        </Provider>));
        await waitForExportAssets(host);
        frames.push(capture.record(host.firstElementChild!));
        if (performance.now() - lastYield > 40) {
          await new Promise(resolve => setTimeout(resolve, 0));
          lastYield = performance.now();
        }
      }
    }
    return { deck: playback, film: await capture.finish() };
  } finally {
    root.unmount();
    host.remove();
  }
}
