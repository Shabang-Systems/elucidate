import { useEffect, useRef } from "react";
import { store, useAppSelector } from "../store";
import { createSelector } from "@reduxjs/toolkit";
import { shallowEqual } from "react-redux";
import { fontSources, setDocumentFonts } from "./document-fonts";
import { pageGlyphs } from "./pdf-glyphs";
type State = ReturnType<typeof store.getState>;
const selectSources = createSelector(
  (state: State) => state.slides.objects,
  (state: State) => state.slides.animation,
  fontSources,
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
      retainPdfs(sources);
      const documents = await Promise.allSettled(
        sources.map(async (src) => (await pdfPages(src)).map(({ page }) => pageGlyphs(page))),
      );
      if (current)
        setDocumentFonts(
          new Map(
            documents.flatMap((result, i) =>
              result.status === "fulfilled" ? [[sources[i], result.value] as const] : [],
            ),
          ),
        );
    });
    return () => {
      current = false;
    };
  }, [sources]);
}
