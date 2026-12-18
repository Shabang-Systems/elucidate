import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Scene } from "../scene";

// The browser preview has no deck directory. Keep its assets for this tab only.
export const embeddedAssets = new Map<string, string>();
const preview = new Map<string, Blob>();

export function imageSources({ objects, animation }: Pick<Scene, "objects" | "animation">) {
  const sources = new Set<string>();
  for (const { content } of Object.values(objects)) {
    if (content.kind === "image") sources.add(content.src);
  }
  // A sparse keyframe can replace the image without restating its kind.
  for (const step of Object.values(animation?.transitions ?? {})) {
    for (const [id, change] of Object.entries(step.changes)) {
      if (objects[id]?.content.kind !== "image") continue;
      const content = change.content as { src?: string } | undefined;
      if (typeof content?.src === "string") sources.add(content.src);
    }
  }
  return sources;
}

export async function saveAsset(blob: Blob) {
  if (!blob.size || blob.size > 64 * 1024 * 1024) throw new Error("asset_size");
  if (isTauri()) return invoke<string>("save_asset", new Uint8Array(await blob.arrayBuffer()));
  const ext = blob.type === "application/x-fontdata" ? "fntdata" : blob.type.split("/")[1] || "bin";
  const src = `assets/${crypto.randomUUID()}.${ext}`;
  preview.set(src, blob);
  return src;
}

export async function readAsset(src: string) {
  const url = embeddedAssets.get(src);
  if (url) return (await fetch(url)).blob();
  const file = preview.get(src);
  if (file) return file;
  const bytes = await invoke<ArrayBuffer>("read_asset", { src });
  const ext = src.split(".").pop()?.toLowerCase();
  return new Blob([bytes], {
    type: ext === "fntdata" ? "application/x-fontdata" : ext === "pdf" ? "application/pdf" : "image/" + (ext === "jpg" ? "jpeg" : ext),
  });
}

export function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
