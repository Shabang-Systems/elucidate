import { invoke, isTauri } from "@tauri-apps/api/core";
import { fontSources } from "../api/media/document-fonts";
import { readAsset } from "../api/media/assets";
import type { Scene } from "../api/scene";
import { STRINGS } from "../assets/strings.js";

export async function exportPlayer(scene: Scene) {
  const { library, alignment, ...deck } = scene;
  const sources = new Set(fontSources(deck.objects, deck.animation));
  for (const { content } of Object.values(deck.objects)) if (content.kind === "image") sources.add(content.src);
  const assets: Record<string, string> = {};
  for (const src of sources) {
    const blob = await readAsset(src);
    assets[src] = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
  const { js, css } = await import("virtual:player");
  const json = JSON.stringify({ deck, assets }).replace(/</g, "\\u003c");
  const html = `<!doctype html><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${STRINGS.files.name}</title><style>${css}</style><div id="root"></div>
<script type="application/json" id="deck">${json}</script><script>${js.replace(/<\/script/gi, "<\\/script")}</script>`;
  if (isTauri()) return invoke("export_player", new TextEncoder().encode(html));
  const a = document.createElement("a");
  a.download = STRINGS.files.name + ".html";
  a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
