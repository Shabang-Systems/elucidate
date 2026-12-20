import { useCallback, useEffect, useRef } from "react";
import { defaultLayout } from "../../api/frame";
import { initialTextSize, slideSize, type Point } from "../../api/scene";
import { editScene, editText, setSelection, setTool } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import type { Item } from "../../components/scene";
import { useAlignment } from "./useAlignment";

const template = { id: "", x: 0, y: 0 };
export const footprints: Record<"frame" | "slide" | "circle" | "rectangle" | "text", Item> = {
  frame: { ...template, kind: "object", content: { kind: "frame", layout: defaultLayout }, width: 720, height: 480 },
  slide: { ...template, kind: "slide", ...slideSize },
  rectangle: { ...template, kind: "object", content: { kind: "rectangle" }, width: 240, height: 160 },
  circle: { ...template, kind: "object", content: { kind: "circle" }, width: 180, height: 180 },
  text: { ...template, kind: "object", content: { kind: "text", text: "", autoSize: true }, ...initialTextSize },
};

export function placementOrigin(item: Item, point: Point): Point {
  if (item.content?.kind !== "circle") return point;
  return { x: point.x - item.width / 2, y: point.y - item.height / 2 };
}

export function usePlacement(pan: boolean, localPoint: (x: number, y: number) => Point) {
  const dispatch = useAppDispatch();
  const { tool, x, y, zoom } = useAppSelector(state => state.slides.viewport);
  const footprint = !pan && (tool === "frame" || tool === "circle" || tool === "rectangle" || tool === "slide" || tool === "text") ? footprints[tool] : null;
  const { preview, align, clear } = useAlignment();
  const cursor = useRef<(Point & { bypass: boolean }) | null>(null);

  const cancel = useCallback(() => {
    cursor.current = null;
    clear();
  }, [clear]);

  const hover = useCallback((px: number, py: number, bypass: boolean) => {
    if (!footprint) return;
    cursor.current = { x: px, y: py, bypass };
    const local = localPoint(px, py);
    const point = { x: (local.x - x) / zoom, y: (local.y - y) / zoom };
    align(footprint, placementOrigin(footprint, point), point, bypass);
  }, [footprint, align, x, y, zoom, localPoint]);

  useEffect(() => {
    if (!footprint) {
      if (cursor.current) cancel();
      return;
    }
    const refresh = () => {
      const current = cursor.current;
      if (current) hover(current.x, current.y, current.bypass);
    };
    refresh();
    window.addEventListener("scroll", refresh, true);
    return () => window.removeEventListener("scroll", refresh, true);
  }, [footprint, hover, cancel]);

  const place = (start: Point, end: Point, bypass: boolean, drop: boolean, constrain: boolean) => {
    if (!footprint) return;
    const radius = Math.hypot(end.x - start.x, end.y - start.y);
    const drag = radius * zoom >= 3;
    const box = drag && (tool === "frame" || tool === "rectangle");
    const square = box && tool === "rectangle" && constrain;
    const circle = drag && tool === "circle";
    let source = footprint;
    let pointer = end;
    let raw = placementOrigin(source, end);
    if (box) {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      const width = square ? side : Math.max(1, Math.abs(dx));
      const height = square ? side : Math.max(1, Math.abs(dy));
      source = { ...footprint, width, height };
      raw = { x: start.x - (dx < 0 ? width : 0), y: start.y - (dy < 0 ? height : 0) };
      pointer = { x: raw.x + width / 2, y: raw.y + height / 2 };
    } else if (circle) {
      source = { ...footprint, width: 2 * radius, height: 2 * radius };
      pointer = start;
      raw = placementOrigin(source, start);
    }
    const { snap: { origin }, source: placed, absolute } = align(source, raw, pointer, bypass, drop, false, box && !square ? "draw" : undefined);
    if (!drop) return;
    cursor.current = null;
    const id = crypto.randomUUID();
    const { content, width, height } = placed;
    dispatch(editScene(content
      ? { type: "addObject", id, origin, width, height, content, pointer, absolute }
      : { type: "addSlide", id, origin }));
    dispatch(setTool("select"));
    if (content?.kind === "text") dispatch(editText(id));
    else dispatch(setSelection(content ? [id] : []));
  };

  return { placing: !!footprint, preview, align, cancel, hover, place };
}
