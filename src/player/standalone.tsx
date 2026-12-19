import { loadAssetFonts } from "../api/media/document-fonts";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "../api/store";
import { restoreScene } from "../api/slides";
import { publish, setDesk } from "../api/cels/studio";
import { embeddedAssets } from "../api/media/assets";
import { Player } from "./player";
import type { Scene } from "../api/scene";
import { beginning } from "./sequence";
import { Recorded, prepareFrame, type Film } from "./frames/film";
import "./standalone.css";

const source = document.getElementById("deck")!;
const data: { deck: Scene; film: Film; file?: string; assets: Record<string,string> } = JSON.parse(source.textContent!);

// A short stable URL lets both windows share a decoded image. Reassigning
// multi-megabyte data URLs to SVG nodes can block the first and last ticks.
function localUrl(url: string) {
  const header = /^data:(image\/[^;,]+);base64,/.exec(url);
  if (!header) return url;
  const bytes = atob(url.slice(header[0].length));
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
  return URL.createObjectURL(new Blob([buffer], {type: header[1]}));
}

for (const [src, url] of Object.entries(data.assets)) embeddedAssets.set(src, localUrl(url));
const originals = data.film.images.map(src => data.assets[src] ?? src);
data.film.images = data.film.images.map(src => embeddedAssets.get(src) ?? localUrl(src));
store.dispatch(publish(data.deck));
store.dispatch(restoreScene(data.deck));
store.dispatch(setDesk({ enabled: true }));
void Promise.all([
  loadAssetFonts(data.deck, "playback"),
  prepareFrame(data.film, beginning(data.deck)),
]).then(() => createRoot(document.getElementById("root")!).render(
  <Provider store={store}>
    <Recorded.Provider value={{ film: data.film, originals, screens: new Set() }}>
      <Player deck={data.deck} file={data.file ?? decodeURIComponent(location.pathname.split("/").pop() ?? "")}/>
    </Recorded.Provider>
  </Provider>
));
