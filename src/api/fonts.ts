import { invoke, isTauri } from "@tauri-apps/api/core";
import { STRINGS } from "../assets/strings.js";

// Standalone browser previews have no native host and may restrict font enumeration.
type FontWindow = Window & { queryLocalFonts?: () => Promise<{ family: string }[]> };

const families = (names: string[]) => [...new Set(["Carlito", ...names.filter(font => !/^switzer/i.test(font))])].sort();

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
