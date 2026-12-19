import { readAsset } from "./assets";
import { fontPayload } from "./font-data";

export const faceSlots = ["regular", "bold", "italic", "boldItalic"] as const;
// SVG snapshots use an isolated font set and need the original face bytes.
export const fontFiles = new WeakMap<FontFace, Blob | string>();
const loaded = new Map<string, Promise<FontFace[]>>();

// The four ordered slots keep style selection independent of file names.
// Asset paths also give two different decks' copies distinct CSS families.
export function fontAsset(key: string) {
  if (!key.startsWith("font:")) return;
  const stop = key.indexOf("#");
  const paths = key.slice(5, stop).split(",");
  if (stop < 0 || stop === key.length - 1 || paths.length !== 4 || !paths.some(Boolean) ||
      paths.some(path => path && (!path.startsWith("assets/") || !/^[a-z0-9_-]+\.fntdata$/i.test(path.slice(7))))) return;
  // CSS folds family names to lowercase. Escape capitals and punctuation
  // so a filename cannot collide with another face or a slot separator.
  const family = "Elucidate_" + paths.map(path => path.slice(7).replace(/\.fntdata$/, "")
    .replace(/[^a-z0-9]/g, c => "-" + c.charCodeAt(0).toString(16))).join("_");
  return { paths, family, name: key.slice(stop + 1) };
}

export function loadFontAsset(key: string) {
  const asset = fontAsset(key);
  if (!asset) return;
  let task = loaded.get(key);
  if (!task) {
    task = Promise.allSettled(asset.paths.map(async (path, index) => {
      if (!path) return;
      const data = fontPayload(await (await readAsset(path)).arrayBuffer());
      if (!data) return;
      const face = await new FontFace(asset.family, data, {
        weight: index % 2 ? "700" : "400", style: index >= 2 ? "italic" : "normal",
      }).load();
      fontFiles.set(face, new Blob([data], { type: "font/otf" }));
      document.fonts.add(face);
      return face;
    })).then(results => {
      const faces = results.flatMap(r => r.status === "fulfilled" && r.value ? [r.value] : []);
      if (!faces.length) loaded.delete(key);
      return faces;
    });
    loaded.set(key, task);
  }
  return task;
}
