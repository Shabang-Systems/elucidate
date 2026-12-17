import { createAction, createNextState, createSelector, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { insertCel } from "./author";
import { emptyScene, type Scene } from "../scene";
import { emptyAnimation, type Animation } from "../animation";

export type AnimationTool = "emphasis" | "connect" | "bend" | "handle" | "measure";
export type Cursor = { owner: string; index: number };
export type Desk = {
  base: Scene;
  enabled: boolean;
  showLinks?: boolean;
  link?: string;
  endpoint?: number;
  slide: string;
  positions: Record<string, string>;
  draft?: Cursor & { id: string };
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
      const draft = state.draft;
      if (draft && payload.animation?.sequences[draft.owner]?.some(f => f.id === draft.id)) {
        state.positions[draft.owner] = draft.id;
        state.draft = undefined;
      }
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
      Object.assign(state, payload);
    },
    seek(state, { payload }: PayloadAction<Cursor & { draft?: string; turnSheet?: boolean; progress?: number; playing?: boolean; focused?: boolean; inspect?: boolean }>) {
      state.widgetDraft=undefined;
      const { owner, index, draft } = payload;
      const slot = state.draft?.owner === owner ? state.draft.index : undefined;
      const at = slot && index > slot ? index - 1 : index;
      if (state.link) {
        if (draft || index < 0 || index > 1) return;
        state.endpoint = index;
      } else if (draft) {
        if (slot !== undefined) return;
        state.draft = { owner, index, id: draft };
      } else if (slot !== index) {
        const frame = state.base.animation?.sequences[owner]?.[at - 1];
        if (frame) state.positions[owner] = frame.id;
        else delete state.positions[owner];
        state.draft = undefined;
      }
      state.inspect = payload.inspect ? at : undefined;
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
export const selectAnimation = createSelector(
  [({ studio }: State) => studio.base.animation ?? emptyAnimation, ({ studio }: State) => studio.draft],
  (data, draft) => {
    if (!draft) return data;
    return createNextState(data, next => {
      insertCel(next, draft.owner, draft.index - 1, false, draft.id);
    });
  },
);
export function position(studio: Desk, owner: string) {
  const frames = studio.base.animation?.sequences[owner] ?? [];
  return frames.findIndex(f => f.id === studio.positions[owner]) + 1;
}
export const selectOwner = ({ studio, slides }: State) =>
  studio.slide && (slides.viewport.scope || studio.slide);
export function selectIndex(state: State) {
  const owner = selectOwner(state);
  const { studio } = state;
  return studio.draft?.owner === owner ? studio.draft.index : position(studio, owner);
}
