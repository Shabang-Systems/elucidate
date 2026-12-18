import { useEffect, useRef } from "react";
import { store, useAppSelector } from "../store";
import { createSelector } from "@reduxjs/toolkit";
import { shallowEqual } from "react-redux";
import { loadFontAsset } from "./font-assets";
import { fontReferences, setDocumentFonts } from "./document-fonts";
import { pageGlyphs } from "./pdf-glyphs";
type State = ReturnType<typeof store.getState>;
const selectSources = createSelector(
  (state: State) => state.slides.objects,
  (state: State) => state.slides.animation,
  fontReferences,
);

export function useDeckFonts() {
  const sources = useAppSelector(selectSources, shallowEqual);
  const loaded = useRef(false);
  useEffect(() => {
    if (!sources.length && !loaded.current) return;
    loaded.current = true;
    let current = true;
    void import("./pdf").then(async ({ pdfPages, retainPdfs }) => {
      if (!current) return;
      const fonts = sources.filter(key => key.startsWith("font:"));
      const pdfs = sources.filter(key => !key.startsWith("font:"));
      retainPdfs(pdfs);
      await Promise.allSettled(fonts.map(loadFontAsset));
      const documents = await Promise.allSettled(
        pdfs.map(async (src) => (await pdfPages(src)).map(({ page }) => pageGlyphs(page))),
      );
      if (current)
        setDocumentFonts(
          new Map(
            documents.flatMap((result, i) =>
              result.status === "fulfilled" ? [[pdfs[i], result.value] as const] : [],
            ),
          ), fonts,
        );
    });
    return () => {
      current = false;
    };
  }, [sources]);
}
