import { createAction, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { emptyScene, type Scene } from "../scene";
import { emptyAnimation, type Animation } from "../animation";

export type AnimationTool = "visibility" | "emphasis" | "connect" | "bend" | "handle" | "measure";
export type Cursor = { owner: string; index: number };
export type Desk = {
  base: Scene;
  enabled: boolean;
  showLinks?: boolean;
  visibilityTarget?: string;
  link?: string;
  endpoint?: number;
  slide: string;
  positions: Record<string, string>;
  tool?: AnimationTool;
  widgetDraft?: { owner?:string; id:string; value:import("../animation").Change };
  ghosts: boolean;
  playing: boolean;
  turnSheet?: boolean;
  progress?: number;
  inspect?: number;
  focused: boolean;
  pending?: boolean;
  failed?: boolean;
};
const initialState: Desk = {
  base: emptyScene, enabled: false, slide: "", positions: {}, ghosts: true, playing: false, focused: false,
};
const studio = createSlice({
  name: "studio", initialState,
  reducers: {
    publish(state, { payload }: PayloadAction<Scene>) {
      // Undo can remove the frame that owned the first edit. Keep its predecessor in view.
      for (const [owner, id] of Object.entries(state.positions)) {
        const frames = payload.animation?.sequences[owner] ?? [];
        if (frames.some(f => f.id === id)) continue;
        const previous = state.base.animation?.sequences[owner] ?? [];
        const at = previous.findIndex(f => f.id === id);
        const fallback = frames[Math.min(at, frames.length) - 1];
        if (fallback) state.positions[owner] = fallback.id;
        else delete state.positions[owner];
      }
      state.base = payload;
      if (state.link && !payload.animation?.slideLinks?.[state.link]) {
        state.link = undefined;
        state.enabled = false;
        state.slide = "";
        state.progress = undefined;
        state.playing = false;
        state.tool = undefined;
        state.inspect = undefined;
      }
      if (state.slide && !payload.slides[state.slide]) {
        state.slide = "";
        state.enabled = false;
      }
    },
    setDesk(state, { payload }: PayloadAction<Partial<Omit<Desk, "base">>>) {
      if ("tool" in payload || payload.enabled===false) state.widgetDraft=undefined;
      if ("tool" in payload || payload.enabled === false || (payload.slide && payload.slide !== state.slide)) {
        state.visibilityTarget = undefined;
      }
      Object.assign(state, payload);
    },
    seek(state, { payload }: PayloadAction<Cursor & { turnSheet?: boolean; progress?: number; playing?: boolean; focused?: boolean; inspect?: boolean }>) {
      state.widgetDraft=undefined;
      const { owner, index } = payload;
      if (state.link) {
        if (index < 0 || index > 1) return;
        state.endpoint = index;
      } else {
        const frame = state.base.animation?.sequences[owner]?.[index - 1];
        if (frame) state.positions[owner] = frame.id;
        else delete state.positions[owner];
      }
      state.inspect = payload.inspect ? index : undefined;
      state.turnSheet = !!payload.turnSheet;
      state.progress = payload.progress;
      state.playing = !!payload.playing;
      state.focused = !!payload.focused;
    },
  },
});
export const animate = createAction<Animation>("studio/animate");
export const { publish, setDesk, seek } = studio.actions;
export const studioReducer = studio.reducer;

type State = { studio: Desk; slides: { viewport: { scope?: string } } };
export const selectAnimation = ({ studio }: State) => studio.base.animation ?? emptyAnimation;
export function position(studio: Desk, owner: string) {
  const frames = studio.base.animation?.sequences[owner] ?? [];
  return frames.findIndex(f => f.id === studio.positions[owner]) + 1;
}
export const selectOwner = ({ studio, slides }: State) =>
  studio.slide && (slides.viewport.scope || studio.slide);
export function selectIndex(state: State) {
  return position(state.studio, selectOwner(state));
}
