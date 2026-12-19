import { assignField, properties } from "./cels/values";
import type { LayoutEdit, SpacingHint } from "./frame";
import type { CircularArc } from "./arc";
import type { DrawingTool } from "./path";
import type { ObjectStyle } from "./style";
import type { Selection, ResizePreview } from "./selection";
import { original, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { slideSize, editScene as applySceneEdit, emptyScene, type Box, type ImageCrop, type ImageTile, type Point, type Scene, type SceneEdit } from "./scene";

type Marquee = Point & { width: number; height: number };
export type Camera = Point & { zoom: number };
type Viewport = Camera & {
  pointerTool: "select" | "resize";
  penTool: "pen" | "bend";
  shape: "rectangle" | "circle" | "line" | "sketch";
  tool: DrawingTool | "bend" | "select" | "resize" | "pan" | "slide" | "frame" | "rectangle" | "circle" | "text";
  scope?: string;
  selection: Selection;
  hovered: string | null;
  editingPath: string | null;
  spacingHint: SpacingHint | null;
  layoutPreview: LayoutEdit | null;
  shearPreview?: Record<string, number>;
  tilePreview?: Record<string, ImageTile>;
  cropPreview?: Record<string, ImageCrop>;
  arcPreview: Record<string, CircularArc> | null;
  stylePreview: Record<string, ObjectStyle> | null;
  resize: ResizePreview | null;
  marquee: Marquee | null;
};

const zoomBounds = { min: 0.025, max: 8 };

export function fitSlide(box: Box, width: number, height: number): Camera {
  // Leave 38px above the slide label for overlaid window controls.
  const top = 64, bottom = width <= 865 ? 150 : 90;
  const room = height - top - bottom;
  const scale = Math.min((width - 48) / box.width, room / box.height);
  const zoom = Math.max(zoomBounds.min, Math.min(zoomBounds.max, scale));
  return {
    zoom,
    x: width / 2 - (box.x + box.width / 2) * zoom,
    y: top + room / 2 - (box.y + box.height / 2) * zoom,
  };
}

function defaultView(width: number): Viewport {
  const zoom = Math.max(zoomBounds.min, Math.min(zoomBounds.max, width * 0.8 / slideSize.width));
  return { x: 0, y: 0, zoom, tool: "select", pointerTool:"select", shape: "circle", penTool: "pen",
    selection: { ids: [], editing: null }, hovered: null, editingPath: null, spacingHint: null, layoutPreview: null, arcPreview: null, stylePreview: null, resize: null, marquee: null };
}

function reconcileSelection(state: Scene & { viewport: Viewport }) {
  const view = state.viewport;
  const { selection, scope } = view;
  if (scope && !state.objectOrder.some(id => state.objects[id].groups?.includes(scope))) view.scope = undefined;
  selection.ids = selection.ids.filter(id => state.objects[id] || state.slides[id]);
  if (selection.editing && !state.objects[selection.editing]) selection.editing = null;
  if (view.editingPath && !state.objects[view.editingPath]) view.editingPath = null;
  if (view.hovered && !state.objects[view.hovered]) view.hovered = null;
  if (view.resize?.id && !state.objects[view.resize.id]) view.resize = null;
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
      state.animation = payload.animation;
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
    enterGroup(state, { payload }: PayloadAction<string | undefined>) {
      state.viewport.scope = payload;
      state.viewport.selection = { ids: [], editing: null };
    },
    leaveGroup(state) {
      const scope = state.viewport.scope;
      if (!scope) return;
      const ids = state.objectOrder.filter(id => state.objects[id].groups?.includes(scope));
      const path = state.objects[ids[0]]?.groups ?? [];
      state.viewport.scope = path[path.indexOf(scope) - 1];
      state.viewport.selection = { ids, editing: null };
    },
    selectParentFrame(state) {
      const selection = state.viewport.selection;
      const frame = state.objects[selection.ids[0]]?.frame;
      if (selection.ids.length === 1) {
        state.viewport.selection = { ids: frame ? [frame] : [], editing: null };
      }
    },
    clearObjectFocus(state) {
      Object.assign(state.viewport, {
        scope: undefined, selection: { ids: [], editing: null }, editingPath: null, hovered: null,
        stylePreview: null, cropPreview: undefined, tilePreview: undefined, shearPreview: undefined, arcPreview: null, layoutPreview: null, resize: null, marquee: null, spacingHint: null,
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
    previewShear(state, { payload }: PayloadAction<Viewport["shearPreview"]>) {
      state.viewport.shearPreview = payload;
    },
    previewTiles(state, { payload }: PayloadAction<Viewport["tilePreview"]>) {
      state.viewport.tilePreview = payload;
    },
    previewCrops(state, { payload }: PayloadAction<Viewport["cropPreview"]>) {
      state.viewport.cropPreview = payload;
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
    previewSolved(state, { payload }: PayloadAction<{ baseline: Scene["objects"]; projected: Scene["objects"] }>) {
      const current = original(state)!.objects;
      const { baseline, projected } = payload;
      for (const id of Object.keys(projected)) {
        if (projected[id] !== baseline[id] && current[id] === baseline[id]) state.objects[id] = projected[id];
      }
    },
    previewField(state, { payload }: PayloadAction<{ id: string; path: string; value: unknown }>) {
      const item = state.objects[payload.id];
      if (!item) {
        const slide = state.slides[payload.id];
        if (slide && payload.path === "opacity" && typeof payload.value === "number") slide.opacity = payload.value;
        if (slide && typeof payload.value === "string") slide.background = payload.value;
        return;
      }
      const next = properties(item);
      assignField(next, payload.path, payload.value);
      if (next.content.kind === "circle" && (payload.path === "width" || payload.path === "height") && typeof payload.value === "number") {
        next.width = next.height = payload.value;
      }
      state.objects[payload.id] = next;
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
      if (tool === "select" || tool === "resize") state.viewport.pointerTool = tool;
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
      Object.assign(state.viewport, { ...defaultView(payload), pointerTool: state.viewport.pointerTool, shape: state.viewport.shape, penTool: state.viewport.penTool, tool: state.viewport.tool, selection: state.viewport.selection });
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

export const { previewSolved, previewField, enterGroup, leaveGroup, clearObjectFocus, previewTextSize, showSpacing, selectParentFrame, previewLayout, reportStorage, editPath, previewShear, previewTiles, previewCrops, previewArcs, previewStyle, setSelection, hoverObject, previewResize, editText, editScene, restoreScene, showMinimap, restoreCamera, setTool, panBy, zoomAt, resetView, setMarquee } = slides.actions;
export const slidesReducer = slides.reducer;
