import { useEffect, useRef, useState } from "react";
import { store, useAppSelector } from "../store";
import { createSelector } from "@reduxjs/toolkit";
import { shallowEqual } from "react-redux";
import { loadFontAsset } from "./font-assets";
import { fontReferences, loadPdfGlyphs, setDocumentFonts } from "./document-fonts";
type State = ReturnType<typeof store.getState>;
const selectTemplateFonts = createSelector(
  (state: State) => state.studio.base.library?.templates,
  templates => templates?.flatMap(t => fontReferences(Object.fromEntries(t.objects), t.animation)) ?? [],
);
const selectSources = createSelector(
  (state: State) => state.studio.base.objects,
  (state: State) => state.studio.base.animation,
  selectTemplateFonts,
  (objects, animation, templates) => {
    const live = fontReferences(objects, animation);
    return templates.length ? [...new Set([...live, ...templates])].sort() : live;
  },
);

export function useDeckFonts() {
  const sources = useAppSelector(selectSources, shallowEqual);
  const loaded = useRef(false);
  const [ready, setReady] = useState<string[]>();
  useEffect(() => {
    if (!sources.length && !loaded.current) return;
    loaded.current = true;
    let current = true;
    void import("./pdf").then(async ({ retainPdfs }) => {
      if (!current) return;
      const fonts = sources.filter(key => key.startsWith("font:"));
      const pdfs = sources.filter(key => !key.startsWith("font:"));
      retainPdfs(pdfs);
      const [pages, faces] = await Promise.all([loadPdfGlyphs(pdfs), Promise.allSettled(fonts.map(loadFontAsset))]);
      if (!current) return;
      setDocumentFonts(pages, fonts.filter((_, i) => {
        const result = faces[i];
        return result.status === "fulfilled" && result.value?.length;
      }));
      setReady(sources);
    });
    return () => {
      current = false;
    };
  }, [sources]);
  return !sources.length || ready === sources;
}
