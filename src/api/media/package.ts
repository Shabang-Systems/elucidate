import type { Scene } from "../scene";
import { dataUrl, imageSources, readAsset } from "./assets";
import { fontSources } from "./document-fonts";

// A required file takes precedence over any optional previews sharing its path.
export function mediaSources(scene: Scene) {
  const required = imageSources(scene);
  for (const src of fontSources(scene.objects, scene.animation)) required.add(src);
  const previews = new Map<string, string[]>();
  for (const [id, { content }] of Object.entries(scene.objects)) {
    if (content.kind !== "math" || !content.artwork) continue;
    const { src } = content.artwork;
    if (required.has(src)) continue;
    const ids = previews.get(src) ?? [];
    ids.push(id);
    previews.set(src, ids);
  }
  return { required, previews };
}

// Clipboard fragments carry editable sources. Film capture only needs to
// validate them here, then embeds the pixels and faces used by the stage.
export async function packMedia(scene: Scene, purpose: "clipboard" | "playback" = "clipboard") {
  const { required, previews } = mediaSources(scene);
  const assets: Record<string, string> = {};
  for (const src of required) {
    const blob = await readAsset(src);
    if (purpose === "clipboard") assets[src] = await dataUrl(blob);
  }
  let objects = scene.objects;
  for (const [src, ids] of previews) {
    const blob = await readAsset(src).catch(() => null);
    if (blob) {
      if (purpose === "clipboard") assets[src] = await dataUrl(blob);
      continue;
    }
    // Drop stale links only in the outgoing copy. The same path in another
    // document might point to unrelated pixels.
    if (objects === scene.objects) objects = { ...objects };
    for (const id of ids) {
      const item = objects[id];
      if (item.content.kind === "math")
        objects[id] = { ...item, content: { kind: "math", source: item.content.source } };
    }
  }
  return { scene: { ...scene, objects }, assets };
}
