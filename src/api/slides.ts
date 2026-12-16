import type { LayoutEdit, SpacingHint } from "./frame";
import type { CircularArc } from "./arc";
import type { DrawingTool } from "./path";
import type { ObjectStyle } from "./style";
import type { Selection, ResizePreview } from "./selection";
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { slideSize, editScene as applySceneEdit, emptyScene, type Point, type Scene, type SceneEdit } from "./scene";

type Marquee = Point & { width: number; height: number };
export type Camera = Point & { zoom: number };
type Viewport = Camera & {
  penTool: "pen" | "bend";
  shape: "rectangle" | "circle" | "line" | "sketch";
  tool: DrawingTool | "bend" | "select" | "pan" | "slide" | "frame" | "rectangle" | "circle" | "text";
  selection: Selection;
  hovered: string | null;
  editingPath: string | null;
  spacingHint: SpacingHint | null;
  layoutPreview: LayoutEdit | null;
  arcPreview: Record<string, CircularArc> | null;
  stylePreview: Record<string, ObjectStyle> | null;
  resize: ResizePreview | null;
  marquee: Marquee | null;
};

const zoomBounds = { min: 0.025, max: 8 };

function defaultView(width: number): Viewport {
  const zoom = Math.max(zoomBounds.min, Math.min(zoomBounds.max, width * 0.8 / slideSize.width));
  return { x: 0, y: 0, zoom, tool: "select", shape: "circle", penTool: "pen",
    selection: { ids: [], editing: null }, hovered: null, editingPath: null, spacingHint: null, layoutPreview: null, arcPreview: null, stylePreview: null, resize: null, marquee: null };
}

function reconcileSelection(state: Scene & { viewport: Viewport }) {
  const view = state.viewport;
  const { selection } = view;
  selection.ids = selection.ids.filter(id => state.objects[id] || state.slides[id]);
  if (selection.editing && !state.objects[selection.editing]) selection.editing = null;
  if (view.editingPath && !state.objects[view.editingPath]) view.editingPath = null;
  if (view.hovered && !state.objects[view.hovered]) view.hovered = null;
  if (view.resize && !state.objects[view.resize.id]) view.resize = null;
}

const slides = createSlice({
  name: "slides",
  initialState: { ...emptyScene, viewport: defaultView(window.innerWidth), minimapOpen: false, storageIssue: null as string | null },
  reducers: {
    editScene(state, action: PayloadAction<SceneEdit>) {
      applySceneEdit(state, action);
      if (action.payload.type === "deleteItems" || action.payload.type === "joinPaths") reconcileSelection(state);
    },
    restoreScene(state, { payload }: PayloadAction<Scene>) {
      Object.assign(state, payload);
      reconcileSelection(state);
    },
    reportStorage(state, { payload }: PayloadAction<string | null>) {
      state.storageIssue = payload;
    },
    showMinimap(state, { payload }: PayloadAction<boolean>) {
      state.minimapOpen = payload;
    },
    restoreCamera(state, { payload }: PayloadAction<Camera>) {
      Object.assign(state.viewport, payload);
    },
    selectParentFrame(state) {
      const selection = state.viewport.selection;
      const frame = state.objects[selection.ids[0]]?.frame;
      if (selection.ids.length === 1 && frame) {
        state.viewport.selection = { ids: [frame], editing: null };
        state.viewport.hovered = null;
      }
    },
    clearObjectFocus(state) {
      Object.assign(state.viewport, {
        selection: { ids: [], editing: null }, editingPath: null, hovered: null,
        stylePreview: null, arcPreview: null, layoutPreview: null, resize: null, marquee: null, spacingHint: null,
      });
    },
    setSelection(state, { payload }: PayloadAction<string[]>) {
      const ids = payload.filter(id => state.objects[id] || state.slides[id]);
      state.viewport.selection = { ids, editing: null };
    },
    hoverObject(state, { payload }: PayloadAction<string | null>) {
      state.viewport.hovered = payload;
    },
    editPath(state, { payload }: PayloadAction<string | null>) {
      state.viewport.editingPath = payload;
      if (payload) state.viewport.selection = { ids: [payload], editing: null };
    },
    previewArcs(state, { payload }: PayloadAction<Viewport["arcPreview"]>) {
      state.viewport.arcPreview = payload;
    },
    showSpacing(state, { payload }: PayloadAction<SpacingHint | null>) {
      state.viewport.spacingHint = payload;
    },
    previewLayout(state, { payload }: PayloadAction<LayoutEdit | null>) {
      state.viewport.layoutPreview = payload;
    },
    previewStyle(state, { payload }: PayloadAction<Viewport["stylePreview"]>) {
      state.viewport.stylePreview = payload;
    },
    previewResize(state, { payload }: PayloadAction<ResizePreview | null>) {
      state.viewport.resize = payload;
    },
    previewTextSize(state, { payload }: PayloadAction<[number, number] | undefined>) {
      state.viewport.selection.draftSize = payload;
    },
    editText(state, { payload }: PayloadAction<string | null>) {
      const selection = state.viewport.selection;
      if (payload) selection.ids = [payload];
      selection.draftSize = undefined;
      selection.editing = payload;
    },
    setTool(state, action: PayloadAction<Viewport["tool"]>) {
      state.viewport.editingPath = null;
      const tool = action.payload;
      if (tool === "rectangle" || tool === "circle" || tool === "line" || tool === "sketch") state.viewport.shape = tool;
      if (tool === "pen" || tool === "bend") state.viewport.penTool = tool;
      state.viewport.tool = tool;
      state.viewport.hovered = null;
      state.viewport.marquee = null;
    },
    panBy(state, { payload }: PayloadAction<Point>) {
      state.viewport.x += payload.x;
      state.viewport.y += payload.y;
    },
    resetView(state, { payload }: PayloadAction<number>) {
      Object.assign(state.viewport, { ...defaultView(payload), shape: state.viewport.shape, penTool: state.viewport.penTool, tool: state.viewport.tool, selection: state.viewport.selection });
    },
    zoomAt(state, { payload }: PayloadAction<{ origin: Point; factor: number }>) {
      const { origin, factor } = payload;
      const view = state.viewport;
      const zoom = Math.max(zoomBounds.min, Math.min(zoomBounds.max, view.zoom * factor));
      if (zoom === view.zoom) return;
      const ratio = zoom / view.zoom;
      // Keep the same canvas point beneath the pinch origin.
      view.x = origin.x + (view.x - origin.x) * ratio;
      view.y = origin.y + (view.y - origin.y) * ratio;
      view.zoom = zoom;
    },
    setMarquee(state, action: PayloadAction<Marquee | null>) {
      state.viewport.marquee = action.payload;
    },
  },
});

export const { clearObjectFocus, previewTextSize, showSpacing, selectParentFrame, previewLayout, reportStorage, editPath, previewArcs, previewStyle, setSelection, hoverObject, previewResize, editText, editScene, restoreScene, showMinimap, restoreCamera, setTool, panBy, zoomAt, resetView, setMarquee } = slides.actions;
export const slidesReducer = slides.reducer;
