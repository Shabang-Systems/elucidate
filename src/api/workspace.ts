import { invoke, isTauri } from "@tauri-apps/api/core";
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

const workspace = createSlice({
  name: "workspace",
  initialState: { importing: "idle" as "busy" | "idle" | "failed", format: null as "pdf" | "pptx" | null, path: isTauri() ? undefined : "", failed: false, busy: false, templates: false, presenting: false, exporting: "idle" as "busy" | "idle" | "failed" },
  reducers: {
    exportOptions(state, action: PayloadAction<"pdf" | "pptx" | null>) { state.format = action.payload; },
    present(state, action: PayloadAction<boolean>) { state.presenting = action.payload; },
    importing(state, action: PayloadAction<"busy" | "idle" | "failed">) { state.importing = action.payload; },
    exporting(state, action: PayloadAction<"busy" | "idle" | "failed">) { state.exporting = action.payload; },
    showTemplates(state, action: PayloadAction<boolean>) { state.templates = action.payload; },
    opened(state, action: PayloadAction<string | null>) {
      state.path = action.payload ?? "";
    },
    choosing(state, action: PayloadAction<boolean>) {
      state.busy = action.payload;
      state.failed = false;
    },
    failed(state) {
      state.busy = false;
      state.failed = true;
    },
  },
});
export const { importing, exportOptions, present, exporting, showTemplates, opened, choosing, failed } = workspace.actions;
export const workspaceReducer = workspace.reducer;

export function deckName(path: string) {
  return path.split(/[\\/]/).pop()?.replace(/\.elucidation$/i, "");
}

export function chooseDecks(create: boolean, recent?: string) {
  return async (dispatch: (a: ReturnType<typeof choosing | typeof failed>) => void) => {
    dispatch(choosing(true));
    try {
      await invoke("choose_decks", { create, recent });
      dispatch(choosing(false));
    } catch (error) {
      console.error(error);
      dispatch(failed());
    }
  };
}
