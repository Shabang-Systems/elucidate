import { invoke, isTauri } from "@tauri-apps/api/core";
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

type ExportStatus = "idle" | "choosing" | "busy" | "failed";

const workspace = createSlice({
  name: "workspace",
  initialState: { propertiesCollapsed: false, importing: "idle" as "busy" | "idle" | "failed", format: null as "pdf" | "pptx" | null, path: isTauri() ? undefined : "", failed: null as string | null, busy: false, templateTarget: null as string | null, presenting: null as string | null, exporting: "idle" as ExportStatus },
  reducers: {
    toggleProperties(state) { state.propertiesCollapsed = !state.propertiesCollapsed; },
    exportOptions(state, action: PayloadAction<"pdf" | "pptx" | null>) { state.format = action.payload; },
    present(state, action: PayloadAction<string | null>) { state.presenting = action.payload; },
    importing(state, action: PayloadAction<"busy" | "idle" | "failed">) { state.importing = action.payload; },
    exporting(state, action: PayloadAction<ExportStatus>) { state.exporting = action.payload; },
    showTemplates(state, action: PayloadAction<string | null>) { state.templateTarget = action.payload; },
    opened(state, action: PayloadAction<string | null>) {
      state.path = action.payload ?? "";
      if (action.payload) state.failed = null;
    },
    choosing(state, action: PayloadAction<boolean>) {
      state.busy = action.payload;
      state.failed = null;
    },
    failed(state, action: PayloadAction<string>) {
      state.busy = false;
      state.failed = action.payload;
    },
  },
});
export const { toggleProperties, importing, exportOptions, present, exporting, showTemplates, opened, choosing, failed } = workspace.actions;
export const workspaceReducer = workspace.reducer;

export function deckName(path: string) {
  return path.split(/[\\/]/).pop();
}

export function chooseDecks(create: boolean, recent?: string) {
  return async (dispatch: (a: ReturnType<typeof choosing | typeof failed>) => void) => {
    dispatch(choosing(true));
    try {
      await invoke("choose_decks", { create, recent });
      dispatch(choosing(false));
    } catch (error) {
      console.error(error);
      dispatch(failed(String(error)));
    }
  };
}
