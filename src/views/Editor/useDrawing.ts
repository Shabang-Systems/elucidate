import { useCallback, useEffect, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { fitPath, lineTip, smoothSketch, type DrawingTool, type Knot } from "../../api/path";
import type { Point } from "../../api/scene";
import { editScene, setSelection, setTool } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { SHORTCUTS } from "../../shotcuts.js";

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function useDrawing() {
  const dispatch = useAppDispatch();
  const { tool, zoom } = useAppSelector(state => state.slides.viewport);
  const drawing = tool === "line" || tool === "pen" || tool === "sketch";
  const anchors = useRef<Knot[]>([]);
  const [draft, setDraft] = useState<Knot[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);
  const reset = useCallback(() => {
    anchors.current = [];
    setDraft([]);
    setCursor(null);
  }, []);
  useEffect(reset, [tool, reset]);

  const commit = (kind: DrawingTool, nodes: Knot[], closed = false) => {
    reset();
    if (nodes.length < 2) return;
    const { x, y, width, height, content } = fitPath(kind, nodes, closed);
    const id = crypto.randomUUID();
    dispatch(editScene({ type: "addObject", id, content, origin: { x, y }, width, height, pointer: nodes[0] }));
    if (kind !== "sketch") dispatch(setTool("select"));
    dispatch(setSelection([id]));
  };

  useHotkeys(SHORTCUTS.components.canvas.finishPath, () => commit("pen", anchors.current),
    { enabled: tool === "pen" && draft.length > 1, preventDefault: true });
  const draw = (start: Point, end: Point, drop: boolean, constrain: boolean) => {
    if (!drawing) return;
    const points = anchors.current;
    if (tool === "pen") {
      setCursor(null);
      const close = points.length >= 3 && distance(start, points[0]) * zoom <= 7;
      const finish = points.length >= 2 && distance(start, points[points.length - 1]) * zoom <= 4;
      if (close || finish) {
        if (drop) commit(tool, points, close);
        return;
      }
      const tip = lineTip(start, end, constrain);
      const node = distance(start, end) * zoom < 2 ? start
        : { ...start, handle: { x: tip.x - start.x, y: tip.y - start.y } };
      const next = [...points, node];
      if (drop) anchors.current = next;
      setDraft(next);
      return;
    }
    if (tool === "line") {
      const length = distance(start, end);
      const tip = lineTip(start, end, constrain);
      const nodes = length * zoom < 2 ? [] : [start, tip];
      if (drop) commit(tool, nodes);
      else setDraft(nodes);
      return;
    }
    if (!points.length) points.push(start);
    if (distance(points[points.length - 1], end) * zoom >= (drop ? 0.5 : 1.5)) points.push(end);
    const nodes = smoothSketch(points);
    if (drop) commit(tool, nodes);
    else setDraft(nodes);
  };

  return { drawing, draft, draw, reset, cursor, setCursor };
}
