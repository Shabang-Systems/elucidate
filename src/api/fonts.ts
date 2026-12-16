import { invoke, isTauri } from "@tauri-apps/api/core";
import { STRINGS } from "../assets/strings.js";

// Standalone browser previews have no native host and may restrict font enumeration.
type FontWindow = Window & { queryLocalFonts?: () => Promise<{ family: string }[]> };

export async function fontFamilies() {
  if (isTauri()) return invoke<string[]>("font_families");
  const browser = window as FontWindow;
  if (browser.queryLocalFonts) {
    try {
      const faces = await browser.queryLocalFonts();
      if (faces.length) return [...new Set(faces.map(face => face.family))].sort();
    } catch { /* Local fonts permission is optional in a browser preview. */ }
  }
  return STRINGS.properties.browserFonts;
}
