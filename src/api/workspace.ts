import { invoke, isTauri } from "@tauri-apps/api/core";
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

const workspace = createSlice({
  name: "workspace",
  initialState: { path: isTauri() ? undefined : "", failed: false, busy: false, templates: false },
  reducers: {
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
export const { showTemplates, opened, choosing, failed } = workspace.actions;
export const workspaceReducer = workspace.reducer;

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
