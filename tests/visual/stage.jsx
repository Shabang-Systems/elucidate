import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "../../src/api/store";
import { mediaSources } from "../../src/api/media/package";
import { readAsset } from "../../src/api/media/assets";
import { loadAssetFonts } from "../../src/api/media/document-fonts";
import { decodeDeck } from "../../src/api/import/deck";
import { editScene, emptyScene } from "../../src/api/scene";
import { beginning, successors } from "../../src/player/sequence";
import { waitForExportAssets } from "../../src/player/export-assets";
import { Stage } from "../../src/player/stage";
import "../../src/App.css";

const host = document.getElementById("root");
host.style.height = "100vh";
const root = createRoot(host);
let deck;
const cues = new Map();

window.decodeFixture = async name => {
  const file = new File([await (await fetch("/fixture")).blob()], name);
  return decodeDeck(file, emptyScene);
};

window.loadDeck = async ({ payload, scene, compare }) => {
  if (scene) {
    window.__TAURI_INTERNALS__ = {
      async invoke(command, { src }) {
        if (command !== "read_asset" || !src.startsWith("assets/")) throw new Error(command);
        const response = await fetch("/media/" + src.slice(7));
        if (!response.ok) throw new Error(src);
        return response.arrayBuffer();
      },
    };
  }
  deck = scene ? JSON.parse(scene) : structuredClone(emptyScene);
  if (payload) editScene(deck, { type: "edit", payload });
  if (compare) {
    const { required, previews } = mediaSources(deck);
    for (const src of [...required, ...previews.keys()]) {
      const body = await (await readAsset(src)).arrayBuffer();
      const response = await fetch("/media/" + src.slice(7), { method: "POST", body });
      if (!response.ok) throw new Error(src);
    }
  }
  await loadAssetFonts(deck);
  const route = [];
  for (let cue = beginning(deck); cue; ) {
    const slide = deck.order.indexOf(cue.owner) + 1;
    const key = slide + "/" + cue.index;
    if (cues.has(key)) throw new Error("Cyclic route at " + key);
    cues.set(key, cue);
    route.push({ slide, build: cue.index, duration: cue.duration, delay: cue.delay, automatic: cue.automatic });
    const next = successors(deck, cue);
    if (next.length > 1) throw new Error("Ambiguous route at " + key);
    cue = next[0];
  }
  return route;
};

window.renderFrame = async ([frame, slide, build, progress]) => {
  const cue = cues.get(slide + "/" + build);
  if (!cue) throw new Error("Unknown slide/build " + slide + "/" + build);
  flushSync(() => root.render(<Provider store={store}>
    <Stage deck={deck} cue={cue} progress={progress} />
  </Provider>));
  // Avoid rasterizing a partial SVG. Repainting just the tiles touched by
  // each arriving image can change antialiasing on adjacent vector paths.
  if (host.querySelector("[data-asset-pending]")) host.style.visibility = "hidden";
  try {
    await waitForExportAssets(host);
    await document.fonts.ready;
  } catch (error) {
    throw new Error(`Frame ${frame} on slide ${slide}, build ${build} failed (${error.message})`, { cause: error });
  } finally {
    host.style.visibility = "";
  }
  const stage = host.querySelector("[data-stage]");
  if (!stage?.clientWidth || !stage.clientHeight) throw new Error("Empty stage at " + slide + "/" + build);
};
