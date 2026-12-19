import { frameImages, prepareImages, preparePlayback } from "./frames/pictures";
import { fontFiles } from "../api/media/font-assets";
import { createRoot } from "react-dom/client";
import { Player } from "./player";
import type { Scene } from "../api/scene";
import { beginning, successors } from "./sequence";
import { Recorded, type Film, type Projector } from "./frames/film";
import { STRINGS } from "../assets/strings.js";
import "./standalone.css";

type Frames = Omit<Film, "images" | "fonts">;
type Payload = Pick<Film, "images" | "fonts"> & { frames: Frames | string };
const source = document.getElementById("deck")!;
const data: { deck: Scene; film: Payload; file?: string } = JSON.parse(source.textContent!);

function decodeBase64(encoded: string) {
  const bytes = atob(encoded);
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
  return buffer;
}

const { frames, images: originals, fonts } = data.film;
const root = document.getElementById("root")!;
const ready: Promise<Frames> = Promise.resolve(frames).then(payload => {
  if (typeof payload !== "string") return payload;
  const archive = new Blob([decodeBase64(payload)]);
  return new Response(archive.stream().pipeThrough(new DecompressionStream("gzip"))).json();
});

// A short stable URL lets both windows share a decoded image.
const images = originals.map(url => {
  const header = /^data:(image\/[^;,]+);base64,/.exec(url);
  if (!header) return url;
  const buffer = decodeBase64(url.slice(header[0].length));
  return URL.createObjectURL(new Blob([buffer], { type: header[1] }));
});

// A browser may reject a face accepted by the exporting engine. Allow CSS fallbacks.
const faces = Promise.allSettled((fonts ?? []).map(async ({ family, weight, style, url }) => {
  const face = await new FontFace(family, `url("${url}")`, { weight, style }).load();
  fontFiles.set(face, url);
  document.fonts.add(face);
}));

void ready.then(async tables => {
  const film = { ...tables, images, fonts };
  const projector: Projector = { frame: 0, film, originals, screens: new Set(), pictures: new Map() };
  const first = beginning(data.deck);
  const next = successors(data.deck, first)[0];
  const cover = prepareImages(projector, frameImages(film, first));
  void preparePlayback(projector, data.deck, first, next);
  await Promise.all([faces, cover]);
  createRoot(root).render(
    <Recorded.Provider value={projector}>
      <Player deck={data.deck} file={data.file ?? decodeURIComponent(location.pathname.split("/").pop() ?? "")}/>
    </Recorded.Provider>
  );
}, () => {
  root.textContent = STRINGS.player.loadFailed;
});
