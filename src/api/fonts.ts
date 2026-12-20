import { familyFace } from "./media/font-family";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { STRINGS } from "../assets/strings.js";

// Standalone browser previews have no native host and may restrict font enumeration.
type FontWindow = Window & { queryLocalFonts?: () => Promise<{ family: string }[]> };

export function families(names: string[]) {
  const installed = new Set(["Carlito", ...names.filter(font => !/^switzer/i.test(font))]);
  return [...installed].filter(name => {
    const parent = familyFace(name);
    return !parent || !installed.has(parent.family);
  }).sort();
}

export async function fontFamilies() {
  if (isTauri()) return families(await invoke<string[]>("font_families"));
  const browser = window as FontWindow;
  if (browser.queryLocalFonts) {
    try {
      const faces = await browser.queryLocalFonts();
      if (faces.length) return families(faces.map(face => face.family));
    } catch { /* Local fonts permission is optional in a browser preview. */ }
  }
  return families(STRINGS.properties.browserFonts);
}
