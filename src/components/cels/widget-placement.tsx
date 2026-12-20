import type { Point } from "../../api/scene";
import { nearestBorder, nearestSegment } from "../../api/bend";
import { worldKnots } from "../../api/path";
import { STRINGS } from "../../assets/strings.js";

import { useMemo, useContext, useRef, useState, type PointerEvent } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setDesk } from "../../api/cels/studio";
import { crossings, widgetContours } from "../../api/cels/crossings";
import { anchor, polar, type Widget } from "../../api/cels/widgets";
import { selectGroups } from "../../api/groups";
import { setSelection } from "../../api/slides";
import type { Item } from "../scene";
import { WidgetContext } from "./widget-context";
import { useCel } from "./use-cel";
type Endpoint = { id: string; point: Widget; peers?: Widget[] };
type Props = { surface: Item; zoom: number; items: Map<string, Item> };

export function WidgetPlacement({
  surface,
  zoom,
  items,
  tool,
  select,
}: Props & { tool: "measure" | "handle"; select: (id: string) => void }) {
  const widgets = useContext(WidgetContext);
  const groups = useAppSelector(selectGroups);
  const dispatch = useAppDispatch();
  const { modify } = useCel();
  const [hover, setHover] = useState<Endpoint>();
  const gesture = useRef<Endpoint | undefined>(undefined);
  const start = gesture.current;

  const visible = useMemo(
    () =>
      Array.from(items.values()).filter(
        (box) =>
          box.parent === surface.id &&
          box.show !== false &&
          box.opacity !== 0 &&
          (!groups.scope || groups.inside.has(box.id)),
      ),
    [items, surface, groups],
  );
  const candidates = useMemo(() => crossings(visible, surface, zoom), [visible, surface, zoom]);
  const magnets = useMemo(() => {
    const points: Widget[] = [];
    for (const box of visible) {
      const add = (u: number, v: number) => {
        const p = anchor(box, u, v);
        points.push({ widget: "handle", object: box.id, u, v, x: p.x - surface.x, y: p.y - surface.y, locks: {} });
      };
      if (box.content?.kind === "path") box.content.nodes.forEach((n) => add(n.x, n.y));
      for (const u of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) add(u, v);
    }
    return points;
  }, [visible, surface]);
  const outlines = useMemo(() => visible.flatMap((box) => {
    if (!box.width || !box.height) return [];
    if (box.content?.kind === "path") {
      return [{ box, nodes: worldKnots(box.content, box), closed: box.content.closed }];
    }
    return widgetContours(box).map(({ points }) => ({ box, nodes: points, closed: true }));
  }), [visible]);
  const snap = (e: PointerEvent<SVGRectElement>): Endpoint => {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    let point: Widget = { widget: "handle", x, y, locks: {} };
    let id = "",
      best = 12 / zoom;
    for (const [key, h] of widgets) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (h.widget === "handle" && d < best) {
        best = d;
        point = h;
        id = key;
      }
    }
    let crossing;
    for (const candidate of candidates) {
      const d = Math.hypot(candidate.x - x, candidate.y - y);
      if (d < best - 1e-7) {
        best = d;
        crossing = candidate;
      }
    }
    if (crossing) return { id: "", point: crossing.points[0], peers: crossing.points.slice(1) };
    for (const candidate of magnets) {
      const d = Math.hypot(candidate.x - x, candidate.y - y);
      if (d < best - 1e-7) {
        best = d;
        id = "";
        point = candidate;
      }
    }
    if (id || (point.object && best * zoom < 5)) return { point, id };
    for (const { box, nodes, closed } of outlines) {
      const local = anchor(
        { ...box, rotation: -(box.rotation ?? 0) },
        (surface.x + x - box.x) / box.width,
        (surface.y + y - box.y) / box.height,
      );
      const hit = box.content?.kind === "path"
        ? nearestSegment(nodes, closed, local)
        : nearestBorder(nodes, local);
      if (hit.distance >= best) continue;
      best = hit.distance;
      const u = (hit.point.x - box.x) / box.width,
        v = (hit.point.y - box.y) / box.height;
      const snapped = anchor(box, u, v);
      point = { widget: "handle", object: box.id, u, v, x: snapped.x - surface.x, y: snapped.y - surface.y, locks: {} };
    }
    return { point, id };
  };
  return (
    <>
      {candidates.map((p, i) => (
        <circle
          data-crossing=""
          key={i}
          cx={p.x}
          cy={p.y}
          r={3 / zoom}
          strokeWidth={1 / zoom}
          strokeOpacity={hover && Math.hypot(p.x - hover.point.x, p.y - hover.point.y) * zoom < 88 ? 0.85 : 0.35}
          className="fill-tray"
        />
      ))}
      {hover && <WidgetPreview start={start?.point} hover={hover.point} zoom={zoom}
        snapped={!!(hover.point.object || hover.id)} measure={tool === "measure"} />}
      <rect
        data-place={tool}
        width={surface.width}
        height={surface.height}
        stroke="none"
        pointerEvents="all"
        className="cursor-crosshair"
        onPointerDownCapture={(e) => {
          if (e.button) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          const hit = snap(e);
          hit.id ||= crypto.randomUUID();
          gesture.current = hit;
          setHover(hit);
        }}
        onPointerMove={(e) => setHover(snap(e))}
        onLostPointerCapture={() => {
          gesture.current = undefined;
          setHover(undefined);
        }}
        onPointerUp={(e) => {
          const start = gesture.current;
          if (!start) return;
          const end = snap(e),
            a = start.point,
            b = end.point;
          end.id ||= crypto.randomUUID();
          const join =
            tool === "handle" &&
            (a.object || widgets.has(start.id)) &&
            (b.object || widgets.has(end.id)) &&
            Math.hypot(a.x - b.x, a.y - b.y) * zoom >= 4;
          if (join && a.object && a.object === b.object) return;
          const measure = tool === "measure" || join;
          if (measure && Math.hypot(a.x - b.x, a.y - b.y) * zoom < 4) return;
          const existing = measure
            ? [...widgets].find(
                ([, w]) => (w.a === start.id && w.b === end.id) || (w.b === start.id && w.a === end.id),
              )?.[0]
            : widgets.has(end.id)
              ? end.id
              : undefined;
          const id = existing ?? (measure ? crypto.randomUUID() : end.id);
          if (existing) {
            const el = document.querySelector(`[data-attachment="${CSS.escape(existing)}"]`);
            el?.animate([{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }], 420);
          } else
            modify((_, step) => {
              for (const endpoint of measure ? [start, end] : [end]) {
                if (widgets.has(endpoint.id)) continue;
                step.changes[endpoint.id] = endpoint.point;
                for (const peer of endpoint.peers ?? []) {
                  const peerId = crypto.randomUUID();
                  step.changes[peerId] = peer;
                  step.changes[crypto.randomUUID()] = {
                    widget: "measure",
                    a: endpoint.id,
                    b: peerId,
                    ...polar(peer, peer),
                    locks: { distance: true },
                  };
                }
              }
              if (measure) {
                step.changes[id] = join
                  ? { widget: "measure", a: end.id, b: start.id, ...polar(b, b), locks: { distance: true } }
                  : { widget: "measure", a: start.id, b: end.id, ...polar(a, b), locks: {} };
              }
            });
          dispatch(setSelection([]));
          select(id);
          dispatch(setDesk({ tool: undefined }));
        }}
      />
    </>
  );
}

export function WidgetPreview({ start, hover, zoom, snapped, measure }: {
  start?: Point; hover: Point; zoom: number; snapped: boolean; measure: boolean;
}) {
  const preview = start && polar(start, hover);
  return (
    <>
      {start && (
        <line x1={start.x} y1={start.y} x2={hover.x} y2={hover.y} strokeWidth={1 / zoom} />
      )}
      {measure && preview && preview.distance * zoom > 4 && (
        <g transform={`translate(${preview.x} ${preview.y}) scale(${1 / zoom})`}>
          <text y={-9} textAnchor="middle" stroke="none" className="fill-tool-active text-xs font-medium">
            {STRINGS.animation.measurePreview
              .replace("{distance}", String(+preview.distance.toFixed(2)))
              .replace("{angle}", String(+preview.angle.toFixed(1)))}
          </text>
        </g>
      )}
      <circle cx={hover.x} cy={hover.y} r={6 / zoom} strokeWidth={(snapped ? 2 : 1) / zoom} />
    </>
  );
}
