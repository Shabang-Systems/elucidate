import { renderedFont } from "./font-family";
import { useSyncExternalStore } from "react";
import type { GlyphRun } from "./pdf-glyphs";
import type { Scene } from "../scene";

type Source = { pdf?: string; pdfPage?: number; pdfIndex?: number };
type DocumentFonts = Map<string, ReadonlySet<string>>;
type Runs = Map<string, Map<number, GlyphRun>[]>;
const reference = /^pdf:(assets\/[\p{L}\p{N}_. -]+\.pdf)#(.+)$/iu;
export const missingFamily = "ElucidateMissing";
// SVG snapshots have an isolated font set. Keep the source available for
// the lifetime of its registered face without serializing it into the deck.
export const fontFiles = new WeakMap<FontFace, Blob | string>();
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
export function fontSources(objects: Scene["objects"], animation: Scene["animation"]) {
  const sources = new Set<string>();
  const add = (font?: string) => {
    const src = font && reference.exec(font)?.[1];
    if (src) sources.add(src);
  };
  const collect = (type?: { font?: string; runs?: {font?: string}[] }) => {
    add(type?.font);
    for (const run of type?.runs ?? []) add(run.font);
  };
  for (const object of Object.values(objects)) {
    if (object.pdf) sources.add(object.pdf);
    collect(object.style?.typography ?? undefined);
  }
  for (const transition of Object.values(animation?.transitions ?? {}))
    for (const change of Object.values(transition.changes))
      collect((change.style as { typography?: import("../style").Typography } | undefined)?.typography);
  return [...sources].sort();
}

export function setDocumentFonts(pages: Runs) {
  const fonts = new Map<string, Set<string>>();
  for (const [src, document] of pages)
    for (const page of document)
      for (const run of page.values()) {
        if (!run.family) continue;
        const key = `pdf:${src}#${run.font}`;
        if (!fonts.has(key) && utf8.encode(key).length > 1024) continue;
        const names = fonts.get(key) ?? new Set<string>();
        names.add(run.family);
        fonts.set(key, names);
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
  return reference.exec(font)?.[2] ?? font.replace(/^(?:system|fallback):/, "");
}

export function fontStack(font: string, preferred?: string) {
  const subsets = families.get(font);
  if (subsets) {
    const names = new Set(subsets);
    if (preferred) names.delete(preferred);
    return [...(preferred ? [preferred] : []), ...names, missingFamily].join(", ");
  }
  return `${JSON.stringify(fontName(renderedFont(font)))}, Arial, sans-serif`;
}
