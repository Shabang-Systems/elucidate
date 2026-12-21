import { waitForExportAssets } from "../export-assets";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Provider } from "react-redux";
import { loadAssetFonts } from "../../api/media/document-fonts";
import { loadCarlito } from "../../api/media/font-family";
import type { Scene } from "../../api/scene";
import { configureStore } from "@reduxjs/toolkit";
import { publish, setDesk, studioReducer } from "../../api/cels/studio";
import { restoreScene, slidesReducer } from "../../api/slides";
import { Stage } from "../stage";
import { clipKey, filmCues, samples } from "./film";
import { recordedDeck, type Cue } from "../sequence";
import { FrameCapture } from "./capture";

export async function* renderFrames(deck: Scene, cues: Iterable<Cue>, steps: (cue: Cue) => Iterable<number>) {
  await Promise.all([loadCarlito(document.fonts), loadAssetFonts(deck)]);
  // Record one immutable deck, independent of editor selection, transient
  // style previews and edits made while a long export yields to the UI.
  const state = {
    slides: slidesReducer(undefined, restoreScene(deck)),
    studio: studioReducer(studioReducer(undefined, publish(deck)), setDesk({enabled: true})),
  };
  const store = configureStore({ reducer: () => state });
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;top:0;right:100%;pointer-events:none;visibility:hidden";
  document.body.append(host);
  const root = createRoot(host);
  try {
    for (const cue of cues) {
      const { width, height } = deck.slides[cue.owner];
      host.style.width = width + "px";
      host.style.height = height + "px";
      for (const progress of steps(cue)) {
        flushSync(() => root.render(<Provider store={store}>
          <Stage deck={deck} cue={cue} progress={progress}/>
        </Provider>));
        await waitForExportAssets(host);
        yield { cue, stage: host.firstElementChild! };
      }
    }
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function renderFilm(deck: Scene) {
  const playback = recordedDeck(deck);
  const capture = new FrameCapture();
  let lastYield = performance.now();
  for await (const { cue, stage } of renderFrames(deck, filmCues(playback), samples)) {
    const clip = capture.film.clips[clipKey(cue)] ??= [];
    clip.push(capture.record(stage));
    if (performance.now() - lastYield > 40) {
      await new Promise(resolve => setTimeout(resolve, 0));
      lastYield = performance.now();
    }
  }
  return { deck: playback, film: await capture.finish() };
}
