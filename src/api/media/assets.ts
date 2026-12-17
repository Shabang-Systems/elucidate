import { invoke, isTauri } from "@tauri-apps/api/core";

// The browser preview has no deck directory. Keep its assets for this tab only.
export const embeddedAssets = new Map<string, string>();
const preview = new Map<string, Blob>();

export async function saveAsset(blob: Blob) {
  if (!blob.size || blob.size > 64 * 1024 * 1024) throw new Error("asset_size");
  if (isTauri()) return invoke<string>("save_asset", new Uint8Array(await blob.arrayBuffer()));
  const src = `assets/${crypto.randomUUID()}.${blob.type.split("/")[1] || "bin"}`;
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
    type: ext === "pdf" ? "application/pdf" : "image/" + (ext === "jpg" ? "jpeg" : ext),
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
