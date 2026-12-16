import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { SHORTCUTS } from "../shotcuts.js";

export type Scope = keyof typeof SHORTCUTS.components;
type Layer = "click" | "hover" | "gesture";
type Focus = Record<Layer, Scope | null>;
const initialState: Focus = { click: null, hover: null, gesture: null };

const focus = createSlice({
  name: "focus",
  initialState,
  reducers: {
    activate(state, { payload }: PayloadAction<{ layer: Layer; scope: Scope }>) {
      state[payload.layer] = payload.scope;
    },
    release(state, { payload }: PayloadAction<{ layer: Layer; scope: Scope }>) {
      if (state[payload.layer] === payload.scope) state[payload.layer] = null;
    },
  },
});

export const { activate, release } = focus.actions;
export const focusReducer = focus.reducer;
