import { frameImages, prepareImages, preparePlayback } from "./frames/pictures";
import { fontFiles } from "../api/media/font-assets";
import { createRoot } from "react-dom/client";
import { Player } from "./player";
import type { Scene } from "../api/scene";
import { beginning, successors } from "./sequence";
import { Recorded, type Film, type Projector } from "./frames/film";
import "./standalone.css";

const source = document.getElementById("deck")!;
const data: { deck: Scene; film: Film; file?: string } = JSON.parse(source.textContent!);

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

const originals = data.film.images;
data.film.images = originals.map(localUrl);
const projector: Projector = { frame: 0, film: data.film, originals, screens: new Set(), pictures: new Map() };
const first = beginning(data.deck);
const next = successors(data.deck, first)[0];
const cover = prepareImages(projector, frameImages(data.film, first));
void preparePlayback(projector, data.deck, first, next);
// A browser may reject a face accepted by the exporting engine. Allow CSS fallbacks.
void Promise.allSettled([
  ...(data.film.fonts ?? []).map(async ({ family, weight, style, url }) => {
    const face = await new FontFace(family, `url("${url}")`, { weight, style }).load();
    fontFiles.set(face, url);
    document.fonts.add(face);
  }),
  cover,
]).then(() => createRoot(document.getElementById("root")!).render(
  <Recorded.Provider value={projector}>
    <Player deck={data.deck} file={data.file ?? decodeURIComponent(location.pathname.split("/").pop() ?? "")}/>
  </Recorded.Provider>
));
