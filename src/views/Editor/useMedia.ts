import { createSelector } from "@reduxjs/toolkit";
import { shallowEqual } from "react-redux";
import { fontSources, setDocumentFonts } from "../../api/media/document-fonts";
import { pageGlyphs } from "../../api/media/pdf-glyphs";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { store, useAppDispatch, useAppSelector } from "../../api/store";
import { editScene, setSelection, setTool } from "../../api/slides";
import type { Point } from "../../api/scene";
import { importFile } from "../../api/media/import";
import { mathSize } from "../../api/media/math";
import { STRINGS } from "../../assets/strings.js";

type Source = { kind: "html" | "math"; id?: string; source?: string };
type Format = Source["kind"] | "image" | "pdf";

function canvasPoint(x = window.innerWidth / 2, y = window.innerHeight / 2): Point {
  const view = store.getState().slides.viewport;
  return { x: (x - view.x) / view.zoom, y: (y - view.y) / view.zoom };
}

type State = ReturnType<typeof store.getState>;
const selectSources = createSelector(
  (state: State) => state.slides.objects,
  (state: State) => state.slides.animation,
  fontSources,
);

export function useMedia() {
  const sources = useAppSelector(selectSources, shallowEqual);
  const loaded = useRef(false);
  useEffect(() => {
    if (!sources.length && !loaded.current) return;
    loaded.current = true;
    let current = true;
    void import("../../api/media/pdf").then(async ({ pdfPages, retainPdfs }) => {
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
  const dispatch = useAppDispatch();
  const input = useRef<HTMLInputElement>(null);
  const [editor, open] = useState<Source>();
  const [status, setStatus] = useState("");
  const [format, setFormat] = useState<Exclude<Format, "math">>("html");
  const [recent, setRecent] = useState<"text" | "math">("text");

  const choose = (format: Format) => {
    setStatus("");
    if (format !== "math") setFormat(format);
    dispatch(setTool("select"));
    if (format === "image" || format === "pdf") {
      const field = input.current!;
      field.accept =
        format === "pdf"
          ? "application/pdf,.pdf"
          : "image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp";
      field.value = "";
      field.click();
    } else {
      if (format === "math") setRecent(format);
      open({ kind: format });
    }
  };

  const importFiles = async (files: File[], point = canvasPoint()) => {
    if (!files.length || store.getState().studio.enabled) return;
    dispatch(setTool("select"));
    setStatus(STRINGS.media.loading);
    try {
      const ids: string[] = [];
      for (const file of files) {
        const edit = await importFile(file, point);
        if (store.getState().studio.enabled) throw new Error("mode_changed");
        dispatch(editScene(edit));
        if (edit.type === "importPdf") ids.push(...edit.pages[0].items.map((item) => item.id));
        else ids.push(edit.id);
        point = { x: point.x + 32, y: point.y + 32 };
      }
      dispatch(setSelection(ids));
      setStatus("");
    } catch (error) {
      console.error(error);
      setStatus(STRINGS.media.failed);
    }
  };

  const save = (source: string) => {
    if (!editor) return;
    const { id, kind } = editor;
    if (id) {
      if (kind === "html") dispatch(editScene({ type: "setHtml", id, source }));
      else {
        const box = store.getState().slides.objects[id];
        const natural = mathSize(source);
        let scale = 1;
        if (editor.source) {
          try {
            scale = box.height / mathSize(editor.source).height;
          } catch {
            /* Repair an invalid Org block. */
          }
        }
        dispatch(
          editScene({ type: "setMath", id, source, size: [natural.width * scale, natural.height * scale] }),
        );
      }
    } else {
      const { width, height } = kind === "math" ? mathSize(source) : { width: 640, height: 360 };
      const pointer = canvasPoint(),
        key = crypto.randomUUID();
      dispatch(
        editScene({
          type: "addObject",
          id: key,
          width,
          height,
          pointer,
          origin: { x: pointer.x - width / 2, y: pointer.y - height / 2 },
          content: { kind, source },
        }),
      );
      dispatch(setSelection([key]));
    }
    open(undefined);
  };

  return {
    editor,
    open,
    save,
    choose,
    input,
    format,
    recent,
    setRecent,
    status,
    setStatus,
    importFiles,
    drop(event: DragEvent) {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      void importFiles(Array.from(event.dataTransfer.files), canvasPoint(event.clientX, event.clientY));
    },
  };
}
