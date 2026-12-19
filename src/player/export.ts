import { presentationTitle } from "./title";
import { showDeck } from "./show-deck";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { dataUrl } from "../api/media/assets";
import { packMedia } from "../api/media/package";
import type { Scene } from "../api/scene";
import { STRINGS } from "../assets/strings.js";

async function playerHtml(scene: Scene, file?: string) {
  const { scene: source } = await packMedia(scene, "playback");
  const { js, css } = await import("virtual:player");
  const { notices } = await import("./notices");
  const { renderFilm } = await import("./frames/render");
  const { deck, film } = await renderFilm(source);
  // Keep already-compressed media out of the frame archive. The player
  // can prepare fonts and image URLs while the browser inflates the film.
  const { images, fonts, ...frames } = film;
  let payload: typeof frames | string = frames;
  if (typeof CompressionStream !== "undefined") {
    const raw = new Blob([JSON.stringify(frames)]);
    const compressed = await new Response(raw.stream().pipeThrough(new CompressionStream("gzip"))).blob();
    if (4 * Math.ceil(compressed.size / 3) < raw.size) {
      const url = await dataUrl(compressed);
      payload = url.slice(url.indexOf(",") + 1);
    }
  }
  const json = JSON.stringify({ deck, file, film: { images, fonts, frames: payload } }).replace(/</g, "\\u003c");
  const title = document.createElement("title");
  title.textContent = presentationTitle(file);
  const html = `<!--
     dP dP  8       /
  888888888 88     /  eeee e     e   e eeee e  eeeee eeeee eeeee eeee
   dP dP    88    /   8    8     8   8 8  8 8  8   8 8   8   8   8
888888888   88   /    8eee 8e    8e  8 8e   8e 8e  8 8eee8   8e  8eee
 dP dP          /     88   88    88  8 88   88 88  8 88  8   88  88
            88 /      88ee 88eee 88ee8 88e8 88 88ee8 88  8   88  88ee

${STRINGS.playerSource.about}
-->
<!doctype html>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<!--
${STRINGS.playerSource.credits}
-->
${notices}

${title.outerHTML}<style>${css}</style><div id="root"></div>
<script type="application/json" id="deck">${json}</script><script>${js.replace(/<\/script/gi, "<\\/script")}</script>`;
  return new TextEncoder().encode(html);
}

export type Format = "html" | "pdf" | "pptx";
export async function exportDeck(scene: Scene, format: Format, builds = false, file?: string) {
  const show = showDeck(scene);
  const bytes = format === "html" ? await playerHtml(show, file) : await (await import("./pages")).staticExport(show, format, builds);
  if (isTauri()) return invoke("write_export", bytes);
  const a = document.createElement("a");
  a.download = STRINGS.files.name + "." + format;
  const type = { html: "text/html", pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }[format];
  a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
