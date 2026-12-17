import { pageField, pageNumbers } from "../../api/page-number";
import { transformSelection } from "../../api/group-resize";
import { createNextState, createSelector } from "@reduxjs/toolkit";
import { buildAlignment } from "../../api/alignment";
import type { Scene } from "../../api/scene";
import type { ResizePreview, Selection } from "../../api/selection";
import type { Item } from "../../components/scene";

type State = { studio: { base: Scene; enabled: boolean; slide: string }; slides: Scene & { viewport: { selection: Selection; resize: ResizePreview | null } } };

const selectScene = createSelector(
  (state: State) => state.slides.slides,
  (state: State) => state.slides.order,
  (state: State) => state.slides.objects,
  (state: State) => state.slides.objectOrder,
  (state: State) => state.slides.alignment,
  (state: State) => state.studio.enabled && state.studio.slide,
  (slides, order, objects, objectOrder, alignment, active) => active ? {
    slides, objects, order: order.filter(id => id === active),
    objectOrder: objectOrder.filter(id => objects[id].parent === active), alignment: undefined,
  } : { slides, order, objects, objectOrder, alignment },
);

export const selectAlignment = createSelector(selectScene, scene => scene.alignment ?? buildAlignment(scene));

// Stationary geometry is shared by the editor and minimap throughout a drag.
export function sceneItems(scene: Scene, deck = scene) {
  const { slides, order, objects, objectOrder } = scene;
  const frames = order.map((id): Item => ({ ...slides[id], id, kind: "slide" }));
  const shapes = objectOrder.map((id): Item => {
    const { frame, parent, x, y, width, height, content } = objects[id];
    const base = parent === null ? null : slides[parent];
    const display = content.kind === "text" && content.text.includes(pageField)
      ? { ...content, text: content.text.split(pageField).join(String(parent && pageNumbers(deck).get(parent) || "\u00a0")) }
      : content;
    return { ...objects[id], id, frame, parent, content: display, kind: "object", x: x + (base?.x ?? 0), y: y + (base?.y ?? 0), width, height };
  });
  return [...frames, ...shapes];
}
export const selectItems = createSelector(
  createSelector(selectScene, (state: State) => {
    const edit = state.slides.viewport.resize?.edit;
    return edit?.type === "resizeGroup" || edit?.type === "transformSelection" ? edit : undefined;
  }, (state: State) => state.studio.base, (scene, edit, deck) => sceneItems(edit
    ? createNextState(scene, draft => transformSelection(draft, edit)) : scene, deck)),
  (state: State) => state.slides.viewport.selection,
  (items, { editing, draftSize }) => {
    if (!editing || !draftSize) return items;
    const [width, height] = draftSize;
    return items.map(item => item.id === editing && !item.frame && item.content?.kind === "text" && item.content.autoSize
      ? { ...item, width, height } : item);
  },
);

export const selectFrames = createSelector(selectItems, items => items.filter(item => item.content?.kind === "frame").reverse());
export const selectItemMap = createSelector(selectItems, items => new Map(items.map(item => [item.id, item])));
