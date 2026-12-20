import { createNextState } from "@reduxjs/toolkit";
import { driveObject } from "../../api/cels/drive";
import { entrance } from "../../api/animation";
import { animate, position, selectAnimation, selectOwner, selectIndex, setDesk } from "../../api/cels/studio";
import { useCallback, useRef } from "react";
import type { Handler } from "@use-gesture/react";
import { preview } from "../../api/history";
import { beginStroke, splitSegment } from "../../api/bend";
import { fitPath, lineTip, worldKnots } from "../../api/path";
import { breadcrumbGrab, directions, dragPoint, marqueeIds, reflectedContent, resizeGeometry, type Handle, type ResizeEdit, type ResizePreview } from "../../api/selection";
import { targetMembers } from "../../components/cels/visibility";
import { groupBounds } from "../../api/pivot";
import { selectGroups } from "../../api/groups";
import { editPath, setTool, enterGroup, editScene, editText, panBy, previewResize, previewSolved, setSelection, setMarquee } from "../../api/slides";
import { subtree } from "../../api/frame";
import { store, useAppDispatch, useAppSelector } from "../../api/store";
import type { Item } from "../../components/scene";
import { SHORTCUTS } from "../../shotcuts.js";
import { useSolved } from "./useSolved";
import { selectItemMap, selectItems } from "./layout";
import { useDrawing } from "./useDrawing";
import { usePlacement } from "./usePlacement";

export const tapDistance = 3;
type Mode = { group: string; single?: boolean; handle: Handle } | { bend: ReturnType<typeof beginStroke>["move"]; id: string; closed: boolean } | { draw: true; extend?: { item: Item; reversed: boolean } } | "pan" | "place" | "marquee" | "cancel" | { item: Item; handle?: Handle; endpoint?: number; copying: boolean; targets?: string[] };

export function useCanvasDrag(pan: boolean, localPoint: (x: number, y: number) => { x: number; y: number }) {
  const dispatch = useAppDispatch();
  const draggedCrumb = useRef(false);
  const { x, y, zoom, selection, tool } = useAppSelector(state => state.slides.viewport);
  const groups = useAppSelector(selectGroups);
  const objects = useAppSelector(selectItemMap);
  const { preview: placement, placing, align, cancel, hover, place } = usePlacement(pan, localPoint);
  const solved = useSolved(useAppSelector(selectItems), placement);
  const commit = (action: ReturnType<typeof animate | typeof editScene>) => {
    dispatch(action);
    // Keep the last drag sample for followers while Rust resolves the final pointer.
    // Let the local edit win for anything directly moved, resized or reparented.
    if (solved) dispatch(previewSolved({ baseline: solved.baseline, projected: solved.projected }));
  };
  const drawing = useDrawing();
  const { reset } = drawing;
  const world = (px: number, py: number) => {
    const p = localPoint(px, py);
    return { x: (p.x - x) / zoom, y: (p.y - y) / zoom };
  };
  const clear = useCallback(() => {
    cancel();
    if (store.getState().studio.widgetDraft) dispatch(setDesk({ widgetDraft: undefined }));
    reset();
    dispatch(previewResize(null));
    dispatch(setMarquee(null));
  }, [cancel, dispatch, reset]);

  const onDrag: Handler<"drag"> = ({ initial: [left, top], movement: [dx, dy], delta, active,
    pinching, buttons, memo, event, xy, tap, distance }) => {
    if (pinching || (!active && event.type !== "pointerup")) {
      clear();
      return "cancel";
    }
    const element = event.target;
    let mode: Mode = memo;
    if (!mode) {
      draggedCrumb.current = false;
      const hit = element instanceof HTMLElement ? element.closest<HTMLElement>("[data-object]")?.dataset ?? element.dataset
        : element instanceof SVGElement ? element.dataset : {};
      const studio = store.getState().studio;
      const copying = !studio.enabled && event[SHORTCUTS.components.canvas.duplicate];
      if (element instanceof HTMLElement && element.closest("foreignObject") && !hit.object && !(copying && hit.slideLabel)) return "cancel";
      if (pan || buttons === 4) return "pan";
      if (element instanceof Element && element.closest("[data-route], [data-port]")) return "cancel";
      if (studio.link || (studio.tool && !(hit.crumb && studio.tool === "visibility")) || studio.progress !== undefined) return "cancel";
      if (hit.crumb) {
        const targets = targetMembers(objects, hit.crumb);
        const bounds = groupBounds(targets.map(id => objects.get(id)));
        if (!bounds) return "cancel";
        const item = objects.get(hit.crumb) ?? { ...bounds, id: hit.crumb, kind: "object" as const };
        return { item, targets, copying };
      }
      if (element instanceof Element && element.closest("[data-cel-control]")) return "cancel";
      const handle = hit.handle && Object.prototype.hasOwnProperty.call(directions, hit.handle) ? hit.handle as Handle : undefined;
      const group = hit.object && handle && groups.members.has(hit.object) ? hit.object : undefined;
      if (studio.enabled && hit.slide && (hit.slide !== studio.slide || groups.scope)) return "cancel";
      if (!group && studio.enabled && hit.object) {
        const object = objects.get(hit.object);
        if (object?.parent !== studio.slide || groups.scope && !groups.inside.has(hit.object)) return "cancel";
      }
      const pathId = hit.bend ?? (!drawing.draft.length && hit.insert);
      if (pathId && element instanceof SVGPathElement) {
        const item = objects.get(pathId);
        const matrix = element.getScreenCTM();
        if (item?.content?.kind !== "path" || !matrix) return "cancel";
        const inverse = matrix.inverse();
        const local = (x: number, y: number) => {
          const point = new DOMPoint(x, y).matrixTransform(inverse);
          return { x: item.x + point.x, y: item.y + point.y };
        };
        const { content } = item;
        const nodes = worldKnots(content, item);
        const start = local(left, top);
        if (hit.insert) {
          const split = splitSegment(nodes, content.closed, start);
          if (split) {
            const { content: path } = fitPath("pen", split.nodes, content.closed);
            dispatch(editScene({ type: "setPath", id: item.id, content: path, origin: { x: item.x, y: item.y }, width: item.width, height: item.height }));
            dispatch(setTool("select"));
            dispatch(editPath(item.id));
          }
          return "cancel";
        }
        const { move } = beginStroke(nodes, content.closed, start, event[SHORTCUTS.components.canvas.pullAnchor]);
        const bend: typeof move = (point, shift) => move(local(point.x, point.y), shift);
        return { bend, id: item.id, closed: content.closed };
      }
      if (drawing.drawing) {
        const item = hit.extend && objects.get(hit.extend);
        return { draw: true, extend: item ? { item, reversed: hit.end === "start" } : undefined };
      }
      if (placing) return "place";
      const members = hit.groupEdge && groups.members.get(hit.groupEdge);
      const bounds = members && groupBounds(members.map(key => objects.get(key)));
      const item: Item | undefined = bounds && hit.groupEdge
        ? { ...bounds, id: hit.groupEdge, parent: studio.slide, kind: "object" }
        : objects.get(hit.object ?? hit.slide ?? hit.slideLabel ?? "");
      const endpoint = hit.endpoint === "0" ? 0 : hit.endpoint === "1" ? 1 : undefined;
      if (handle || endpoint !== undefined) event.preventDefault();
      else if (document.activeElement instanceof HTMLTextAreaElement) {
        document.activeElement.blur();
        if (hit.object && !store.getState().slides.objects[hit.object]) return "cancel";
      }
      const proportional = tool === "resize" || event[SHORTCUTS.components.canvas.constrainRectangle];
      mode = group && handle ? { group, handle } : item?.content && handle && proportional
        ? { group: item.id, single: true, handle } : item ? { item, handle, endpoint, copying } : "marquee";
    }

    const drop = event.type === "pointerup";
    const bypass = event[SHORTCUTS.components.canvas.bypassSnap];
    if (mode === "pan") {
      if (active) dispatch(preview(panBy({ x: delta[0], y: delta[1] })));
    } else if (typeof mode === "object" && "group" in mode) {
      const edit = { type: "resizeGroup" as const, id: mode.group, scale: tool === "resize",
        single: mode.single, proportional: event[SHORTCUTS.components.canvas.constrainRectangle], handle: mode.handle, delta: { x: dx / zoom, y: dy / zoom } };
      dispatch(previewResize(drop ? null : { edit }));
      if (drop && (dx || dy)) commit(editScene(edit));
    } else if (typeof mode === "object" && "bend" in mode) {
      const { id, bend, closed } = mode;
      if (drop && tap) {
        dispatch(previewResize(null));
        dispatch(setTool("select"));
        dispatch(editPath(id));
        return "cancel";
      }
      const nodes = bend({ x: xy[0], y: xy[1] }, event[SHORTCUTS.components.canvas.constrainLine]);
      const { content, ...box } = fitPath("pen", nodes, closed);
      const edit = { type: "setPath" as const, id, content, origin: { x: box.x, y: box.y }, width: box.width, height: box.height };
      dispatch(previewResize(drop ? null : { id, box, content, edit }));
      if (drop && !tap) commit(editScene(edit));
    } else if (typeof mode === "object" && "draw" in mode) {
      drawing.draw(world(left, top), world(...xy), drop, event[SHORTCUTS.components.canvas.constrainLine], mode.extend);
    } else if (mode === "place") {
      if (placing) place(world(left, top), world(...xy), bypass, drop, event[SHORTCUTS.components.canvas.constrainRectangle]);
    } else if (mode === "marquee") {
      const area = {
        x: left + Math.min(0, dx), y: top + Math.min(0, dy),
        width: Math.abs(dx), height: Math.abs(dy),
      };
      if (drop) {
        const bounds = { ...world(area.x, area.y), width: area.width / zoom, height: area.height / zoom };
        const studio = store.getState().studio;
        const ids = tap ? [] : marqueeIds(objects.values(), bounds).filter(id =>
          !studio.enabled || (objects.get(id)?.parent === studio.slide && (!groups.scope || groups.inside.has(id))));
        if (groups.scope && (!ids.length || ids.some(id => !groups.inside.has(id)))) dispatch(enterGroup(undefined));
        dispatch(setSelection(groups.expand(ids)));
      }
      dispatch(setMarquee(active ? { ...area, ...localPoint(area.x, area.y) } : null));
    } else if (typeof mode === "object" && "item" in mode) {
      const { item, handle } = mode;
      const { id, content } = item;
      const movement = { x: dx / zoom, y: dy / zoom };
      let resize: ResizePreview | undefined;
      if (mode.endpoint !== undefined && content?.kind === "path" && content.tool === "line") {
        const index = mode.endpoint;
        const nodes = content.nodes.map(node => ({ x: item.x + node.x * item.width, y: item.y + node.y * item.height }));
        const centered = event[SHORTCUTS.components.canvas.resizeFromCenter];
        const pivot = centered ? {
          x: (nodes[0].x + nodes[1].x) / 2, y: (nodes[0].y + nodes[1].y) / 2,
        } : nodes[1 - index];
        const end = { x: nodes[index].x + movement.x, y: nodes[index].y + movement.y };
        const tip = lineTip(pivot, end, event[SHORTCUTS.components.canvas.constrainLine]);
        nodes[index] = tip;
        if (centered) nodes[1 - index] = { x: 2 * pivot.x - tip.x, y: 2 * pivot.y - tip.y };
        const { content: path, ...box } = fitPath("line", nodes, false);
        const edit = { type: "setPath" as const, id, origin: { x: box.x, y: box.y }, width: box.width, height: box.height, content: path };
        resize = { id, box, content: path, edit };
      } else if (handle && content) {
        const edit: ResizeEdit = { type: "resizeObject", id, handle, delta: movement };
        const { box, flip, edges } = resizeGeometry(item, content.kind, handle, movement);
        if (content.kind !== "circle" && (dx || dy)) {
          const [hx, hy] = directions[handle];
          const { source, snap } = align({ ...item, ...box }, { x: box.x, y: box.y }, world(...xy), bypass, drop, false, edges);
          movement.x = edges[0] * source.width - hx * item.width;
          movement.y = edges[1] * source.height - hy * item.height;
          if (item.frame) edit.fit = [!!snap.x?.fit, !!snap.y?.fit];
          Object.assign(box, { x: source.x, y: source.y, width: source.width, height: source.height });
        } else if (drop) cancel();
        resize = { id, edit, box, flip, content: reflectedContent(content, flip) };
      }
      if (resize) {
        dispatch(previewResize(drop ? null : resize));
        if (drop && (dx || dy)) commit(editScene(resize.edit));
      } else if (tap || Math.max(...distance) <= tapDistance) {
        if (mode.targets) return mode;
        if (drop && tap) {
          const unit = groups.expand([id]);
          const outside = groups.scope && !groups.inside.has(id);
          if (outside) dispatch(enterGroup(undefined));
          if (content && event[SHORTCUTS.components.canvas.toggleSelection]) {
            const ids = outside ? [] : selection.ids.filter(key => objects.get(key)?.content);
            dispatch(setSelection(ids.includes(unit[0]) ? ids.filter(key => !unit.includes(key)) : [...ids, ...unit]));
          } else if (groups.unit.has(id) || groups.members.has(id)) {
            dispatch(setSelection(unit));
          } else if (content?.kind === "text" && element instanceof HTMLElement) dispatch(editText(id));
          else if (content || (element instanceof SVGElement && element.dataset.slide === id)) dispatch(setSelection([id]));
        }
      } else if (!dx && !dy) {
        cancel();
      } else {
        const constrain = event[SHORTCUTS.components.canvas.constrainMove];
        const state = store.getState();
        const slide = item.parent && state.slides.slides[item.parent];
        const cursor = world(left, top);
        if (mode.targets) {
          // Attach the nearest point of the box to the pointer once the click threshold is crossed.
          const grab = breadcrumbGrab(item, cursor);
          movement.x += cursor.x - grab.x;
          movement.y += cursor.y - grab.y;
          Object.assign(cursor, grab);
          draggedCrumb.current = true;
        }
        const single = mode.targets ? mode.targets.length === 1 : !selection.ids.includes(id) || selection.ids.length <= 1;
        if (slide && item.parent && single && !mode.copying && !event[SHORTCUTS.components.canvas.duplicate]) {
          const owner = state.studio.enabled ? selectOwner(state) : item.parent;
          const index = state.studio.enabled ? selectIndex(state) : position(state.studio, owner);
          const data = selectAnimation(state);
          const start = { x: cursor.x - slide.x, y: cursor.y - slide.y };
          const driven = driveObject(data, owner, index, state.slides.objects, { object: id }, start, movement);
          if (driven) {
            dispatch(setDesk({ widgetDraft: drop ? undefined : { ...driven, owner } }));
            if (drop) commit(animate(createNextState(data, draft => {
              const key = draft.sequences[owner]?.[index - 1]?.id ?? owner;
              entrance(draft, key).changes[driven.id] = driven.value;
            })));
            return mode;
          }
        }
        const raw = dragPoint(item, movement, constrain);
        const pointer = dragPoint(cursor, movement, constrain);
        mode.copying ||= !store.getState().studio.enabled && event[SHORTCUTS.components.canvas.duplicate];
        const { snap: { origin }, absolute } = align(item, raw, pointer, event[SHORTCUTS.components.canvas.bypassDragSnap], drop, mode.copying, undefined, mode.targets);
        if (!drop) return mode;
        const ids = mode.targets ?? (selection.ids.includes(id) ? selection.ids : groups.expand([id]));
        if (mode.copying) {
          const scene = store.getState().slides;
          const sources = [...subtree(scene, ids)];
          const copies = Object.fromEntries(sources.map(key => [key, crypto.randomUUID()]));
          const memberships = new Set(sources.flatMap(key => scene.objects[key]?.groups ?? []));
          const groupCopies = Object.fromEntries([...memberships].map(key => [key, crypto.randomUUID()]));
          dispatch(editScene({ type: "duplicate", copies, groupCopies, pointer, absolute,
            delta: { x: origin.x - item.x, y: origin.y - item.y } }));
          dispatch(setSelection(content ? ids.map(key => copies[key]) : []));
          return mode;
        }
        if (ids.length > 1 || groups.members.has(id)) {
          commit(editScene({ type: "moveObjects", ids,
            delta: { x: origin.x - item.x, y: origin.y - item.y } }));
        } else commit(editScene(item.kind === "slide"
          ? { type: "moveSlide", id, origin }
          : { type: "moveObject", id, origin, pointer, absolute }));
      }
    }
    return mode;
  };

  return { onDrag, draggedCrumb, solved, placement, placing, clear, hover, drawing };
}
