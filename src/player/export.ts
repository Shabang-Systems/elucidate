import { showDeck } from "./show-deck";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { packMedia } from "../api/media/package";
import type { Scene } from "../api/scene";
import { STRINGS } from "../assets/strings.js";

async function playerHtml(scene: Scene, file?: string) {
  const { scene: deck, assets } = await packMedia(scene);
  const { js, css } = await import("virtual:player");
  const { default: muxerLicense } = await import("../../vendor/export/mp4-muxer.LICENSE?raw");
  const { renderFilm } = await import("./frames/render");
  const film = await renderFilm(deck, assets);
  const json = JSON.stringify({ deck, assets, file, film }).replace(/</g, "\\u003c");
  const html = `<!doctype html><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<!-- ${muxerLicense} -->
<title>${STRINGS.files.name}</title><style>${css}</style><div id="root"></div>
<script type="application/json" id="deck">${json}</script><script>${js.replace(/<\/script/gi, "<\\/script")}</script>`;
  return new TextEncoder().encode(html);
}

export type Format = "html" | "pdf" | "pptx";
export async function exportDeck(scene: Scene, format: Format, builds = false, file?: string) {
  if (isTauri()) {
    const choice = await invoke<boolean | null>("choose_export", { format, builds, label: STRINGS.player.builds });
    if (choice === null) return;
    builds = choice;
  }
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
