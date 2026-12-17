import { invoke, isTauri } from "@tauri-apps/api/core";
import { fontSources } from "../api/media/document-fonts";
import { dataUrl, imageSources, readAsset } from "../api/media/assets";
import type { Scene } from "../api/scene";
import { STRINGS } from "../assets/strings.js";

async function playerHtml(scene: Scene, file?: string) {
  const { library, alignment, ...deck } = scene;
  const sources = imageSources(deck);
  for (const src of fontSources(deck.objects, deck.animation)) sources.add(src);
  const previews = new Set<string>();
  for (const { content } of Object.values(deck.objects)) {
    if (content.kind === "math" && content.artwork) previews.add(content.artwork.src);
  }
  const assets: Record<string, string> = {};
  for (const src of sources) {
    assets[src] = await dataUrl(await readAsset(src));
  }
  for (const src of previews) {
    if (sources.has(src)) continue;
    const blob = await readAsset(src).catch(() => null);
    if (blob) assets[src] = await dataUrl(blob);
  }
  const { js, css } = await import("virtual:player");
  const json = JSON.stringify({ deck, assets, file }).replace(/</g, "\\u003c");
  const html = `<!doctype html><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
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
  const bytes = format === "html" ? await playerHtml(scene, file) : await (await import("./pages")).staticExport(scene, format, builds);
  if (isTauri()) return invoke("write_export", bytes);
  const a = document.createElement("a");
  a.download = STRINGS.files.name + "." + format;
  const type = { html: "text/html", pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }[format];
  a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
