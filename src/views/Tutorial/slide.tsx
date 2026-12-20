import { eased } from "../../api/cels/timing";
import { constrainArm } from "./arm";
import { EdgeStroke } from "../../components/cels/edge-stroke";
import { useLayoutEffect, useRef, useState } from "react";
import type { Point } from "../../api/scene";
import { WidgetGlyph } from "../../components/cels/widget-point";
import { STRINGS } from "../../assets/strings.js";
import { measuredSteps, type Step } from "./steps";
import { dragPoint } from "../../api/selection";
import { SHORTCUTS } from "../../shotcuts.js";
import AlignmentGuides from "../../components/alignment-guides";
import { WidgetPreview } from "../../components/cels/widget-placement";
import { Placement, snapCircle } from "./placement";

export const origin = { x: 160, y: 180 };
export const destination = { x: 480, y: 180 };
const position = (point: Point) => ({ left: point.x / 6.4 + "%", top: point.y / 3.6 + "%" });
const disc = "absolute aspect-square w-[var(--disc)] -translate-1/2 rounded-full";

function slidePoint(e: React.MouseEvent) {
  const box = e.currentTarget.getBoundingClientRect();
  return { x: ((e.clientX - box.left) * 640) / box.width, y: ((e.clientY - box.top) * 360) / box.height };
}

export function Slide({
  step,
  placement,
  place,
  diameter,
  start,
  end,
  update,
  next,
  playing,
  distance,
  hub,
  progress,
}: {
  distance: number;
  hub: Point;
  progress: number;
  step: Step;
  placement: Point;
  place: (point: Point, diameter: number) => void;
  diameter: number;
  start: Point;
  end: Point;
  update: (point: Point) => void;
  next: () => void;
  playing: boolean;
}) {
  const cursor = useRef<(Point & { zoom: number; bypass: boolean }) | undefined>(undefined);
  const drag = useRef<(Point & { point: Point }) | null>(null);
  const [guides, setGuides] = useState<ReturnType<typeof snapCircle>>();
  const [line, setLine] = useState<{ from: Point; to: Point; zoom: number }>();
  const placing = step === "place" || step === "draw";
  const moving = step === "move" || step === "orbit";
  const measured = measuredSteps.includes(step);
  const phase = eased({ ease: "ease" }, progress);
  const point = playing || progress > 0
    ? { x: start.x + (end.x - start.x) * phase, y: start.y + (end.y - start.y) * phase }
    : ["animation", "frame", "compare", "advance"].includes(step) ? start : end;
  const shadow = step === "shadows" || (step === "move" && (point.x !== start.x || point.y !== start.y));
  const overlay = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const svg = overlay.current;
    if (!svg) return;
    const resize = () => setZoom(svg.getBoundingClientRect().width / 640);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [shadow]);
  const blank = ["slide", "place"].includes(step);
  const label = STRINGS.tutorial[step];

  const trackCursor = (e: React.PointerEvent) => {
    if (step !== "slide" && step !== "place" && step !== "circle") return;
    cursor.current = { ...slidePoint(e), zoom: e.currentTarget.getBoundingClientRect().width / 1920,
      bypass: e[SHORTCUTS.components.canvas.bypassSnap] };
  };

  return (
    <div
      onPointerMove={trackCursor}
      onPointerDown={trackCursor}
      onPointerLeave={() => { cursor.current = undefined; }}
      style={
        {
          "--disc": diameter / 6.4 + "%",
          "--drop-x": placement.x + "%",
          "--drop-y": placement.y + "%",
        } as React.CSSProperties
      }
      className={`relative aspect-video w-full touch-none overflow-hidden ${
        blank || step === "circle" ? "bg-map-background" : "border border-slide-edge bg-slide"
      }`}
    >
      {step === "circle" && (
        <div aria-hidden className="pointer-events-none absolute inset-0 origin-top-left border border-slide-edge bg-slide motion-safe:animate-[fit-slide_380ms_ease-out_both]" />
      )}
      {step === "advance" && (
        <button className="absolute inset-0 z-10 cursor-pointer" aria-label={label} disabled={playing} onClick={next} />
      )}
      {placing && <Placement key={step} step={step} place={place} cursor={cursor.current} />}
      {shadow && (
        <span className={disc + " bg-slide-label/20"} style={position(start)} />
      )}
      {!blank && !placing && step !== "circle" && (
        <button
          disabled={!moving}
          aria-label={moving ? label : STRINGS.editor.circle}
          className={disc + " bg-circle enabled:cursor-grab enabled:active:cursor-grabbing"}
          style={position(point)}
          onClick={(e) => {
            if (!e.detail) next();
          }}
          onPointerDown={(e) => {
            if (e.button || !e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, point };
          }}
          onPointerMove={(e) => {
            const from = drag.current;
            if (!from || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const rect = e.currentTarget.parentElement!.getBoundingClientRect();
            const scale = 640 / rect.width;
            const delta = { x: (e.clientX - from.x) * scale, y: (e.clientY - from.y) * scale };
            const p = dragPoint(from.point, delta, e[SHORTCUTS.components.canvas.constrainMove]);
            if (step === "orbit") {
              update(constrainArm(hub, p, distance));
              return;
            }
            const preview = snapCircle({ x: p.x * 3, y: p.y * 3 }, diameter * 3, 1 / (3 * scale),
              e[SHORTCUTS.components.canvas.bypassDragSnap], guides?.snap);
            setGuides(preview);
            update({ x: Math.min(640, Math.max(0, preview.point.x / 3)), y: Math.min(360, Math.max(0, preview.point.y / 3)) });
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            setGuides(undefined);
          }}
          onPointerUp={(e) => {
            const from = drag.current;
            if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) next();
          }}
        />
      )}
      {shadow && <svg ref={overlay} aria-hidden viewBox="0 0 640 360"
        className="pointer-events-none absolute inset-0 w-full text-tool-active opacity-35">
        {Math.hypot(point.x-start.x, point.y-start.y) * zoom > 8 &&
          <EdgeStroke start={start} end={point} zoom={zoom} motion="circle"
            path={`M${start.x} ${start.y} L${point.x} ${point.y}`} />}
      </svg>}
      {step === "move" && guides?.snap && (
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1920 1080">
          <AlignmentGuides snap={guides.snap} box={guides.box} zoom={guides.zoom} />
        </svg>
      )}
      {step === "span" && (
        <span
          aria-hidden
          className="absolute size-3 -translate-1/2 rounded-full border border-tool-active bg-white outline-4 outline-tool-active/15"
          style={position(hub)}
        />
      )}
      {step === "span" && (
        <svg
          viewBox="0 0 1920 1080"
          fill="none"
          className="absolute inset-0 w-full cursor-crosshair stroke-tool-active"
          onPointerDown={(e) => {
            if (e.button || !e.isPrimary) return;
            const { x, y } = slidePoint(e);
            const from = Math.hypot(x - hub.x, y - hub.y) < 32 ? hub : undefined;
            if (!from) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setLine({ from, to: from, zoom: e.currentTarget.getBoundingClientRect().width / 640 });
          }}
          onPointerMove={(e) => {
            if (!line || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const p = slidePoint(e);
            setLine({ ...line, to: Math.hypot(end.x - p.x, end.y - p.y) * line.zoom < 12 ? end : p });
          }}
          onLostPointerCapture={() => setLine(undefined)}
          onPointerUp={(e) => {
            if (!line) return;
            const target = end;
            const { x, y } = slidePoint(e);
            if (Math.hypot(target.x - x, target.y - y) * line.zoom < 12) next();
            setLine(undefined);
          }}
        >
          {line && (
            <WidgetPreview measure zoom={line.zoom / 3} snapped={line.to === end || line.to === hub}
              start={{ x: line.from.x * 3, y: line.from.y * 3 }}
              hover={{ x: line.to.x * 3, y: line.to.y * 3 }} />
          )}
        </svg>
      )}
      {(step === "midpoint" || step === "anchor") && (
        <button
          className="absolute size-8 -translate-1/2 cursor-pointer rounded-full bg-tool-active/10 ring-1 ring-tool-active/40 hover:bg-tool-active/20"
          aria-label={label}
          style={position(step === "anchor" ? hub : { x: (hub.x + end.x) / 2, y: (hub.y + end.y) / 2 })}
          onClick={next}
        />
      )}
      {measured && (
        <div className="pointer-events-none absolute inset-0 stroke-tool-active">
          <svg viewBox="0 0 640 360" className="absolute inset-0 w-full">
            <line x1={hub.x} y1={hub.y} x2={end.x} y2={end.y} vectorEffect="non-scaling-stroke" opacity=".55" />
          </svg>
          {[hub, end, { x: (hub.x + end.x) / 2, y: (hub.y + end.y) / 2 }].map((p, i) => (
            <svg key={i} className="absolute size-5 -translate-1/2" style={position(p)} viewBox="-10 -10 20 20">
              <WidgetGlyph
                measure={i === 2}
                active={(i === 0 && (step === "lockX" || step === "lockY")) || (i === 2 && step === "lock")}
              />
            </svg>
          ))}
        </div>
      )}
    </div>
  );
}
