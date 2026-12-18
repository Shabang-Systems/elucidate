import { useCallback, useRef, useState } from "react";
import { selectGroups } from "../../api/groups";
import { hapticTick } from "../../api/haptics";
import { snapBox, snapEdges, type Snap } from "../../api/alignment";
import { slideAt, type Point } from "../../api/scene";
import { store } from "../../api/store";
import type { Item } from "../../components/scene";
import { inset, subtree } from "../../api/frame";
import { selectAlignment, selectFrames, selectItemMap } from "./layout";

export type Preview = { absolute: boolean; resizing: boolean; moving: Set<string>; pointer: Point; target?: string; source: Item; snap: Snap; copying: boolean };
const zero = { x: 0, y: 0 };

export function useAlignment() {
  const [preview, setPreview] = useState<Preview>();
  const last = useRef<Preview | undefined>(undefined);
  const clear = useCallback(() => {
    last.current = undefined;
    setPreview(undefined);
  }, []);

  const align = useCallback((source: Item, raw: Point, pointer: Point, bypass: boolean, drop = false, copying = false, edges?: "draw" | readonly [number, number], targets?: string[]) => {
    const state = store.getState();
    const scene = state.slides;
    const alignment = selectAlignment(state);
    const resizing = !!edges && edges !== "draw";
    const parent = resizing ? source.parent ?? null : source.kind === "object" ? slideAt(scene, pointer) : null;
    const index = parent === null ? alignment.root : alignment.slides[parent];
    const base = parent === null ? zero : scene.slides[parent];
    const prior = last.current?.source;
    const previous = last.current?.copying === copying && prior?.id === source.id && (edges || (prior.width === source.width && prior.height === source.height))
      ? last.current?.snap : undefined;
    const { ids } = scene.viewport.selection;
    const moving = previous?.index === index ? last.current!.moving : subtree(scene, targets ?? (ids.includes(source.id) ? ids : selectGroups(state).expand([source.id])));
    const excluded = copying ? -1 : previous?.index === index ? previous.excluded :
      moving.size === 1 ? index.ids.indexOf(source.id) : new Set(index.ids.flatMap((id, i) => moving.has(id) ? [i] : []));
    const hit = !resizing && source.kind === "object" ? selectFrames(state).find(item =>
      (copying || !moving.has(item.id)) &&
      pointer.x >= item.x && pointer.x < item.x + item.width && pointer.y >= item.y && pointer.y < item.y + item.height) : undefined;
    // Keep a narrow magnetic rim around free frames. Nested children reserve
    // their ends for sibling insertion, which the Rust solver previews.
    const absolute = !!hit && !hit.frame && !bypass && Math.min(
      pointer.x - hit.x, hit.x + hit.width - pointer.x,
      pointer.y - hit.y, hit.y + hit.height - pointer.y,
    ) <= Math.min(4 / scene.viewport.zoom, hit.width / 5, hit.height / 5);
    const target = absolute ? undefined : hit?.id;
    const context: Snap = { origin: raw, index, excluded, base };
    let snap = context;
    if (!bypass && !target) {
      if (edges) {
        const frame = source.frame && selectItemMap(state).get(source.frame);
        const sizing = scene.objects[source.id]?.sizing;
        const container = frame && frame.content?.kind === "frame" && sizing
          ? inset(inset(frame, frame.content.layout.padding), sizing.margin) : undefined;
        const result = snapEdges({ ...source, ...raw }, context, scene.viewport.zoom,
          edges === "draw" ? undefined : edges, container);
        snap = result.snap;
        source = { ...source, ...result.bounds };
      } else {
        snap = snapBox({ ...source, ...raw }, index, base, scene.viewport.zoom, excluded, previous, source.kind === "object");
      }
    }
    const result = { source, snap, copying, pointer, target, moving, resizing, absolute };
    if (drop) {
      clear();
      return result;
    }
    if ((["x", "y"] as const).some(axis => {
      const match = snap[axis];
      const old = previous?.[axis];
      return match && (old?.anchor !== match.anchor || (!edges && old.offset !== match.offset));
    })) hapticTick();
    last.current = result;
    setPreview(last.current);
    return result;
  }, [clear]);

  return { preview, align, clear };
}
