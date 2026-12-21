import { deckFontFields } from "./media/font-fields";
import { applyMeasuredStyle } from "./selection-style";
import { applyDefault, editLibrary, libraryEdit, type Library, type LibraryEdit } from "./templates";
import type { SlideImport } from "./import/deck";
import type { PdfImport } from "./media/import";
import { transformSelection, type GroupResize, type SelectionTransform } from "./group-resize";
import type { Animation, Pose, TextSteps } from "./animation";
import type { GroupEdit } from "./groups";
import { frameChildren, subtree, type Layout, type Sizing, type LayoutEdit } from "./frame";
import type { CircularArc } from "./arc";
import type { PathContent } from "./path";
import { applyPaste } from "./clipboard/fragment";
import { duplicate, type Duplicate } from "./duplicate";
import { moveObjects, placeObject } from "./membership";
export { slideAt } from "./membership";
import { arrangedOrigins, type Arrangement } from "./arrange";
import { reorder, type StackAction } from "./stack";
import { mirrorText, transformObjects, type Transform } from "./transform";
import type { joinPaths } from "./join";
import { defaultText, type Gradient, type ObjectStyle, type TextRun } from "./style";
import { reflectedContent, resizeGeometry, type ResizeEdit } from "./selection";
import type { Alignment } from "./alignment";
import type { PayloadAction } from "@reduxjs/toolkit";

export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
export const initialTextSize = { width: 108, height: 72 };
export const slideSize = { width: 1920, height: 1080 };
export type MathArtwork = Box & { src: string; stamp: number; ink?: ImageCrop };
export type ImageTile = Box & { enabled: boolean; flipX: boolean; flipY: boolean };
export type ImageCrop = [left: number, top: number, right: number, bottom: number];
export type Content = {kind:"image";src:string;crop?:ImageCrop;pathCrop?:boolean;shear?:number;tile?:ImageTile;mirror?:[boolean,boolean];transpose?:boolean} | {kind:"html";source:string} | {kind:"svg";source:string} | {kind:"math";source:string;artwork?:MathArtwork} | { kind: "frame"; layout: Layout } | PathContent | { kind: "rectangle" } | { kind: "circle"; arc?: CircularArc } | { kind: "text"; text: string; autoSize?: boolean };
// Evaluated appearance only. Authored effects live on the visibility track.
export type Reveal = { effect: string; progress: number; exiting: boolean; textSteps?: TextSteps; rows?: [number[], number[]] };

export type Scene = {
  library?: Library;
  animation?: Animation;
  alignment?: Alignment;
  slides: Record<string, Box & { notes?: string; name: string | null; opacity?: number; gradient?: Gradient; background?: string | null; children: string[] }>;
  order: string[];
  // parent indexes the slide for snapping. frame is the immediate flex container.
  objects: Record<string, Box & Pose & { reveal?: Reveal; pdf?: string; pdfIndex?: number; pdfPage?: number; parent: string | null; frame?: string; groups?: string[]; sizing?: Sizing; content: Content; style?: ObjectStyle }>;
  objectOrder: string[];
};

export const emptyScene: Scene = { alignment: undefined, slides: {}, order: [], objects: {}, objectOrder: [] };
export type Placement = "x" | "y" | "width" | "height" | "rotation" | "opacity";
export type SceneEdit = {type:"paste"; fragment: Scene} | SlideImport | LibraryEdit | { type: "setGradient"; id: string; gradient: Gradient } | PdfImport | { type: "setHtml"; id: string; source: string } | { type: "setSvg"; id: string; source: string } | { type: "setMath"; id: string; source: string; size?: [number,number] } | SelectionTransform | GroupResize | GroupEdit | LayoutEdit | { type: "equalizeChildren"; id: string } | { type: "setBackground"; id: string; color: string } | Duplicate | { type: "moveObjects"; ids: string[]; delta: Point }
  | { type: "setPath"; id: string; origin: Point; width: number; height: number; content: PathContent }
  | { type: "setTiles"; tiles: Record<string, ImageTile> }
  | { type: "setImageShear"; ids: string[]; value: number }
  | { type: "setCrops"; crops: Record<string, ImageCrop> }
  | { type: "setArcs"; arcs: Record<string, CircularArc> }
  | { type: "setPlacement"; id: string; field: Placement; value: number }
  | { type: "replaceFonts"; replacements: Record<string, string> }
  | { type: "setStyle"; styles: Record<string, ObjectStyle>; sizes?: Record<string, [number, number]> }
  | NonNullable<ReturnType<typeof joinPaths>>
  | { type: "transform"; ids: string[]; action: Transform }
  | { type: "stack"; ids: string[]; action: StackAction }
  | { type: "arrange"; ids: string[]; action: Arrangement }
  | { type: "deleteItems"; ids: string[] }
  | ResizeEdit
  | { type: "setText"; autoSize?: boolean; id: string; text: string; runs?: TextRun[]; size?: [number, number] } | { type: "setNotes"; id: string; notes: string } | { type: "renameSlide"; id: string; name: string } | { id: string; origin: Point } & (
  | { type: "addSlide" | "moveSlide" }
  | { type: "addObject"; width: number; height: number; content: Content; absolute?: boolean; pointer?: Point }
  | { type: "moveObject"; absolute?: boolean; pointer: Point }
);

// Optimistic mirror of Scene::apply. Rust confirms the complete membership index.
export function editScene(state: Scene, { payload }: PayloadAction<SceneEdit>) {
  if (payload.type === "replaceFonts") {
    const replacements = new Map(Object.entries(payload.replacements));
    for (const [type, field] of deckFontFields(state)) {
      const font = replacements.get(type[field]!);
      if (font) type[field] = font;
    }
    return;
  }
  if (payload.type === "paste") return applyPaste(state, payload.fragment);
  if (libraryEdit(payload)) return editLibrary(state, payload);
  if (payload.type === "importSlides") {
    const empty = !state.order.length;
    for (const [page, { id, items, pdf, ...slide }] of payload.pages.entries()) {
      state.order.push(id);
      state.slides[id] = { ...slide, children: items.map(item => item.id) };
      // PDF content and styles also belong to the original page used for
      // paint and export comparisons. Only the scene copy may be edited.
      const artwork = pdf ? structuredClone(items) : items;
      for (const [index, { id: key, ...item }] of artwork.entries()) {
        state.objectOrder.push(key);
        state.objects[key] = { ...item, parent: id, ...(pdf && { pdf, pdfPage: page + 1, pdfIndex: index }) };
      }
    }
    const { start, ends, ...tracks } = payload.animation;
    const animation = state.animation ??= structuredClone<Animation>(tracks);
    if (empty && start) animation.start = start;
    if (empty && ends) animation.ends = ends;
    Object.assign(animation.sequences, payload.animation.sequences);
    Object.assign(animation.transitions, payload.animation.transitions);
    Object.assign(animation.introduced, payload.animation.introduced);
    if (payload.animation.endDelays) Object.assign(animation.endDelays ??= {}, payload.animation.endDelays);
    Object.assign(animation.slideLinks ??= {}, payload.animation.slideLinks);
    return;
  }
  if (payload.type === "importPdf") {
    for (const [pageNumber, page] of payload.pages.entries()) {
      const artwork = structuredClone(page.items);
      for (const [pdfIndex, {id, ...item}] of artwork.entries()) {
        state.objectOrder.push(id);
        state.objects[id] = { ...item, parent: null, pdf: payload.src, pdfPage: pageNumber + 1, pdfIndex, groups: page.items.length > 1 ? [page.id] : [] };
        placeObject(state, id, item, page.pointer);
      }
    }
    return;
  }
  if (payload.type === "setHtml" || payload.type === "setSvg" || payload.type === "setMath") {
    if (payload.type === "setMath" && payload.size && state.objects[payload.id])
      [state.objects[payload.id].width,state.objects[payload.id].height] = payload.size;
    const content = state.objects[payload.id]?.content;
    if (content?.kind === "html" || content?.kind === "svg" || content?.kind === "math") content.source = payload.source;
    return;
  }
  if (payload.type === "resizeGroup" || payload.type === "transformSelection") return transformSelection(state, payload);
  if (payload.type === "group") {
    for (const id of payload.ids) {
      const object = state.objects[id];
      const groups = object.groups ??= [];
      groups.splice(payload.scope ? groups.indexOf(payload.scope) + 1 : 0, 0, payload.id);
    }
    return;
  }
  if (payload.type === "ungroup") {
    for (const object of Object.values(state.objects)) {
      if (object.groups?.includes(payload.id)) object.groups = object.groups.filter(id => id !== payload.id);
    }
    return;
  }
  if (payload.type === "setGradient") { state.slides[payload.id].gradient = payload.gradient; return; }
  if (payload.type === "setBackground") {
    const slide = state.slides[payload.id];
    if (slide) slide.background = payload.color;
    return;
  }
  if (payload.type === "equalizeChildren") {
    const frame = state.objects[payload.id]?.content;
    if (frame?.kind !== "frame") return;
    const axis = frame.layout.direction === "row" ? "width" : "height";
    const children = frameChildren(state, payload.id);
    if (children.length < 2) return;
    for (const id of children) {
      const child = state.objects[id];
      if (!child.sizing) continue;
      child.sizing[axis] = "fill";
      child.sizing.weight = 1;
    }
    state.alignment = undefined;
    return;
  }
  if (payload.type === "setLayout") {
    const object = state.objects[payload.id];
    if (payload.layout && object?.content.kind === "frame") object.content.layout = payload.layout;
    if (payload.sizing && object) object.sizing = payload.sizing;
    return;
  }
  if (payload.type === "duplicate") {
    state.alignment = undefined;
    duplicate(state, payload);
    return;
  }
  if (payload.type === "transform" || payload.type === "stack") {
    state.alignment = undefined;
    if (payload.type === "transform") transformObjects(state, payload.ids, payload.action);
    else reorder(state, payload.ids, payload.action);
    return;
  }
  if (payload.type === "arrange") {
    state.alignment = undefined;
    for (const [id, origin] of arrangedOrigins(state, payload.ids, payload.action)) {
      if (payload.ids.length === 1) Object.assign(state.objects[id], origin);
      else placeObject(state, id, origin);
    }
    return;
  }
  if (payload.type === "moveObjects") {
    state.alignment = undefined;
    moveObjects(state, payload.ids, payload.delta);
    return;
  }
  if (payload.type === "moveObject") {
    const item = state.objects[payload.id];
    if (!item) return;
    state.alignment = undefined;
    const base = item.parent === null ? null : state.slides[item.parent];
    moveObjects(state, [payload.id], {
      x: payload.origin.x - (base?.x ?? 0) - item.x,
      y: payload.origin.y - (base?.y ?? 0) - item.y,
    }, payload.pointer);
    return;
  }
  if (payload.type === "joinPaths" || payload.type === "deleteItems") {
    const ids = payload.type === "joinPaths" ? payload.remove : payload.ids;
    const removed = subtree(state, ids);
    state.alignment = undefined;
    for (const id of ids) {
      const slide = state.slides[id];
      if (!slide) continue;
      for (const child of slide.children) removed.add(child);
      delete state.slides[id];
    }
    for (const id of removed) delete state.objects[id];
    state.order = state.order.filter(id => !removed.has(id));
    state.objectOrder = state.objectOrder.filter(id => !removed.has(id));
    for (const id of state.order) {
      const frame = state.slides[id];
      if (frame.children.some(child => removed.has(child))) {
        frame.children = frame.children.filter(child => !removed.has(child));
      }
    }
    if (payload.type === "deleteItems") return;
  }
  if (payload.type === "setTiles") {
    for (const [id, tile] of Object.entries(payload.tiles)) {
      const content = state.objects[id]?.content;
      if (content?.kind === "image") content.tile = tile;
    }
    return;
  }
  if (payload.type === "setImageShear") {
    for (const id of payload.ids) {
      const content = state.objects[id]?.content;
      if (content?.kind === "image") content.shear = payload.value;
    }
    return;
  }
  if (payload.type === "setCrops") {
    for (const [id, crop] of Object.entries(payload.crops)) {
      const content = state.objects[id]?.content;
      if (content?.kind === "image") content.crop = crop;
    }
    return;
  }
  if (payload.type === "setArcs") {
    for (const [id, arc] of Object.entries(payload.arcs)) {
      const content = state.objects[id]?.content;
      if (content?.kind === "circle") content.arc = arc;
    }
    return;
  }
  if (payload.type === "setStyle") {
    for (const [id, style] of Object.entries(payload.styles)) {
      if (state.objects[id]) applyMeasuredStyle(state.objects[id], style, payload.sizes?.[id]);
    }
    return;
  }
  const { id } = payload;
  if (payload.type === "setPlacement") {
    const object = state.objects[id];
    const { field, value } = payload;
    if (state.slides[id] && field === "opacity") state.slides[id].opacity = value;
    if (!object || (object.frame && field !== "rotation" && field !== "opacity")) return;
    object[field] = value;
    if (field === "width" || field === "height") {
      if (object.content.kind === "circle") object.width = object.height = value;
      if (object.content.kind === "text") object.content.autoSize = false;
    }
    state.alignment = undefined;
    return;
  }
  if (payload.type === "setText") {
    const object = state.objects[id];
    if (object?.content.kind !== "text") return;
    object.content.text = payload.text;
    if (payload.autoSize !== undefined) object.content.autoSize = payload.autoSize;
    if (payload.runs) {
      const style = object.style ?? defaultText;
      if (style.typography) object.style = { ...style, typography: { ...style.typography, runs: payload.runs } };
    }
    if (object.content.autoSize && !object.frame && payload.size) {
      [object.width, object.height] = payload.size;
      state.alignment = undefined;
    }
    return;
  }
  if (payload.type === "setNotes") {
    if (state.slides[id]) state.slides[id].notes = payload.notes || undefined;
    return;
  }
  if (payload.type === "renameSlide") {
    if (state.slides[id]) state.slides[id].name = payload.name.trim() || null;
    return;
  }
  state.alignment = undefined;
  if (payload.type === "setPath" || payload.type === "joinPaths") {
    const object = state.objects[id];
    if (object?.content.kind !== "path") return;
    const base = object.parent === null ? null : state.slides[object.parent];
    object.x = payload.origin.x - (base?.x ?? 0);
    object.y = payload.origin.y - (base?.y ?? 0);
    object.width = payload.width;
    object.height = payload.height;
    object.content = payload.content;
    if (payload.content.closed && object.style) {
      delete object.style.startCap;
      delete object.style.endCap;
      delete object.style.startCapSize;
      delete object.style.endCapSize;
    }
    return;
  }
  if (payload.type === "resizeObject") {
    const object = state.objects[id];
    if (object) {
      const { box, flip } = resizeGeometry(object, object.content.kind, payload.handle, payload.delta);
      if (object.content.kind === "text" && object.content.autoSize) object.content.autoSize = false;
      Object.assign(object, box);
      if (flip[0] || flip[1]) {
        object.content = reflectedContent(object.content, flip);
        if (object.content.kind === "text") mirrorText(object, flip);
      }
    }
    return;
  }
  const { origin } = payload;
  switch (payload.type) {
    case "addSlide":
      if (state.slides[id]) return;
      state.order.push(id);
      state.slides[id] = { ...origin, ...slideSize, name: null, children: [] };
      applyDefault(state, id);
      return;
    case "moveSlide":
      if (state.slides[id]) Object.assign(state.slides[id], origin);
      return;
    case "addObject":
      if (state.objects[id]) return;
      state.objectOrder.push(id);
      state.objects[id] = {
        ...origin, width: payload.width, height: payload.height,
        content: payload.content ?? { kind: "rectangle" }, parent: null,
      };
  }
  placeObject(state, id, origin, payload.pointer ?? origin);
  if (payload.type === "addObject") applyDefault(state, id);
}

