import { invoke, isTauri } from "@tauri-apps/api/core";
import { fontAsset } from "../media/font-assets";
import { dataUrl, readAsset, saveAsset } from "../media/assets";
import { mediaSources, packMedia } from "../media/package";
import type { ClipboardFragment } from "./fragment";

export async function encodeSelection({sourceSlide, ...selection}: ClipboardFragment) {
  const { scene, assets } = await packMedia(selection);
  const files = isTauri() ? await invoke("encode_fragment",{ scene }) : undefined;
  // Browser-only previews have no native Org reader.
  return JSON.stringify({ version:1, files, preview:files ? undefined : scene, assets, sourceSlide });
}

export async function decodeSelection(json: string) {
  const {version,files,preview,assets,sourceSlide} = JSON.parse(json);
  if (version !== 1) throw new Error("clipboard_version");
  const scene: ClipboardFragment = isTauri() ? await invoke("decode_fragment",{files}) : preview;
  if (Number.isFinite(sourceSlide?.x) && Number.isFinite(sourceSlide?.y)) {
    scene.sourceSlide = { x: sourceSlide.x, y: sourceSlide.y };
  }
  const paths = new Map<string,string>();
  const { required, previews } = mediaSources(scene);
  for (const src of [...required, ...previews.keys()]) {
    const data = assets?.[src];
    if (typeof data !== "string" || !/^data:(image\/(png|jpeg|webp|gif|bmp|avif)|application\/(pdf|x-fontdata));base64,/i.test(data))
      throw new Error("clipboard_asset");
    // Preserve image identity for Morph without trusting a filename from another deck.
    const existing = await readAsset(src).catch(() => null);
    if (existing && await dataUrl(existing) === data) continue;
    paths.set(src,await saveAsset(await (await fetch(data)).blob()));
  }
  if (!paths.size) return scene;
  // Leave literal filenames in text and HTML alone.
  return JSON.parse(JSON.stringify(scene), (key,value) => {
    if (key === "pdf" || key === "src") return paths.get(value) ?? value;
    if ((key === "font" || key === "bulletFont") && typeof value === "string") {
      const asset = fontAsset(value);
      if (asset) return "font:" + asset.paths.map(src => paths.get(src) ?? src).join(",") + "#" + asset.name;
      if (!value.startsWith("pdf:")) return value;
      const src = value.slice(4,value.indexOf("#"));
      if (paths.has(src)) return value.replace(src, paths.get(src)!);
    }
    return value;
  }) as ClipboardFragment;
}
