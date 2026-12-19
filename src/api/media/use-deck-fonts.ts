import { useEffect, useRef } from "react";
import { store, useAppSelector } from "../store";
import { createSelector } from "@reduxjs/toolkit";
import { shallowEqual } from "react-redux";
import { loadFontAsset } from "./font-assets";
import { fontReferences, loadPdfGlyphs, setDocumentFonts } from "./document-fonts";
type State = ReturnType<typeof store.getState>;
const selectTemplateFonts = createSelector(
  (state: State) => state.slides.library?.templates,
  templates => templates?.flatMap(t => fontReferences(Object.fromEntries(t.objects), t.animation)) ?? [],
);
const selectSources = createSelector(
  (state: State) => state.slides.objects,
  (state: State) => state.slides.animation,
  selectTemplateFonts,
  (objects, animation, templates) => {
    const live = fontReferences(objects, animation);
    return templates.length ? [...new Set([...live, ...templates])].sort() : live;
  },
);

export function useDeckFonts() {
  const sources = useAppSelector(selectSources, shallowEqual);
  const loaded = useRef(false);
  useEffect(() => {
    if (!sources.length && !loaded.current) return;
    loaded.current = true;
    let current = true;
    void import("./pdf").then(async ({ retainPdfs }) => {
      if (!current) return;
      const fonts = sources.filter(key => key.startsWith("font:"));
      const pdfs = sources.filter(key => !key.startsWith("font:"));
      retainPdfs(pdfs);
      const [pages] = await Promise.all([loadPdfGlyphs(pdfs), Promise.allSettled(fonts.map(loadFontAsset))]);
      if (current) setDocumentFonts(pages, fonts);
    });
    return () => {
      current = false;
    };
  }, [sources]);
}
