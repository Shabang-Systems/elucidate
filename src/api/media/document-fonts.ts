import { fontAsset, loadFontAsset } from "./font-assets";
export { fontFiles } from "./font-assets";
import { renderedFont } from "./font-family";
import { useSyncExternalStore } from "react";
import { pageGlyphs, type GlyphRun } from "./pdf-glyphs";
import type { Scene } from "../scene";

type Source = { pdf?: string; pdfPage?: number; pdfIndex?: number };
type DocumentFonts = Map<string, ReadonlySet<string>>;
type Runs = Map<string, Map<number, GlyphRun>[]>;
const reference = /^pdf:(assets\/[\p{L}\p{N}_. -]+\.pdf)#(.+)$/iu;
export const missingFamily = "ElucidateMissing";
const utf8 = new TextEncoder();
const listeners = new Set<() => void>();
let families: DocumentFonts = new Map();
let runs: Runs = new Map();

export function useDocumentFonts() {
  return useSyncExternalStore(subscribe, () => families);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// A reused font keeps its source link even when all the PDF artwork is deleted.
export function fontReferences(objects: Scene["objects"], animation: Scene["animation"]) {
  const sources = new Set<string>();
  const add = (font?: string) => {
    const src = font && reference.exec(font)?.[1];
    if (src) sources.add(src);
    if (font && fontAsset(font)) sources.add(font);
  };
  const collect = (type?: { font?: string; bulletFont?: string; runs?: {font?: string}[] }) => {
    add(type?.font);
    add(type?.bulletFont);
    for (const run of type?.runs ?? []) add(run.font);
  };
  for (const object of Object.values(objects)) {
    if (object.pdf) sources.add(object.pdf);
    collect(object.style?.typography ?? undefined);
  }
  for (const transition of Object.values(animation?.transitions ?? {}))
    for (const change of Object.values(transition.changes)) {
      collect((change.style as { typography?: import("../style").Typography } | undefined)?.typography);
      // A timed style can use a face absent from both settled poses.
      for (const hold of change.timing?.runHolds ?? []) collect(hold);
    }
  return [...sources].sort();
}

export async function loadPdfGlyphs(sources: string[]) {
  const { pdfPages } = await import("./pdf");
  const documents = await Promise.allSettled(
    sources.map(async src => (await pdfPages(src)).map(({ page }) => pageGlyphs(page))),
  );
  return new Map(documents.flatMap((result, i) =>
    result.status === "fulfilled" ? [[sources[i], result.value] as const] : [],
  ));
}

export async function loadAssetFonts(scene: Scene) {
  const refs = fontReferences(scene.objects, scene.animation);
  const fonts = refs.filter(key => key.startsWith("font:"));
  await Promise.all(fonts.map(loadFontAsset));
  const missing = refs.filter(key => !key.startsWith("font:") && !runs.has(key));
  if (!missing.length) return;
  // An export can start before the editor effect has published PDF outlines.
  // Its route may omit other slides whose fonts the editor still needs.
  const previous = runs;
  const pages = await loadPdfGlyphs(missing);
  if (runs === previous && pages.size)
    setDocumentFonts(new Map([...runs, ...pages]), [...families.keys(), ...fonts]);
}

export function fontSources(objects: Scene["objects"], animation: Scene["animation"]) {
  const sources = fontReferences(objects, animation).flatMap(key => fontAsset(key)?.paths.filter(Boolean) ?? [key]);
  return [...new Set(sources)].sort();
}

// Use the same portable reference for imported styles and the picker.
export function pdfFontReference(src: string, run: GlyphRun) {
  if (!run.family) return;
  const key = `pdf:${src}#${run.font}`;
  if (reference.test(key) && utf8.encode(key).length <= 1024) return key;
}

export function setDocumentFonts(pages: Runs, assets: string[] = []) {
  const fonts = new Map<string, Set<string>>();
  for (const [src, document] of pages)
    for (const page of document)
      for (const run of page.values()) {
        const key = pdfFontReference(src, run);
        if (!key || !run.family) continue;
        const names = fonts.get(key) ?? new Set<string>();
        names.add(run.family);
        fonts.set(key, names);
      }
  for (const key of assets) {
    const asset = fontAsset(key);
    if (asset) fonts.set(key, new Set([asset.family]));
  }
  runs = pages;
  families = fonts;
  for (const notify of listeners) notify();
}

export function sourceGlyphs({ pdf, pdfPage = 1, pdfIndex }: Source) {
  if (pdf && pdfIndex !== undefined) return runs.get(pdf)?.[pdfPage - 1]?.get(pdfIndex);
}

// Early imports used the fallback family for every text operator. Resolve it
// per label, allowing a single PDF page to contain several different fonts.
export function resolvedFont(item: Source, font: string) {
  const run = sourceGlyphs(item);
  if (run?.family && (font === run.font || font === run.legacyFont || font === "Arial")) {
    const key = `pdf:${item.pdf}#${run.font}`;
    if (families.has(key)) return key;
  }
  return font;
}

// An explicit choice of the old fallback is different from an unedited label.
export function chosenFont(item: Source, font: string) {
  return resolvedFont(item, font) === font ? font : `system:${font}`;
}

export function fontName(font: string) {
  return fontAsset(font)?.name ?? reference.exec(font)?.[2] ?? font.replace(/^(?:system|fallback):/, "");
}

export function fontStack(font: string, preferred?: string) {
  const asset = fontAsset(font);
  if (asset) return asset.family + ", Carlito, Arial, sans-serif";
  const subsets = families.get(font);
  if (subsets) {
    const names = new Set(subsets);
    if (preferred) names.delete(preferred);
    return [...(preferred ? [preferred] : []), ...names, missingFamily].join(", ");
  }
  return `${JSON.stringify(fontName(renderedFont(font)))}, Arial, sans-serif`;
}
