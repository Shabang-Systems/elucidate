import { alignmentFeedback } from "../../api/haptics";
import { eased } from "../../api/cels/timing";
import { EdgeStroke } from "../../components/cels/edge-stroke";
import { useLayoutEffect, useRef, useState } from "react";
import type { Point } from "../../api/scene";
import { STRINGS } from "../../assets/strings.js";
import { connectionSteps, type Step } from "./steps";
import { dragPoint } from "../../api/selection";
import { SHORTCUTS } from "../../shotcuts.js";
import AlignmentGuides from "../../components/alignment-guides";
import SelectionBox from "../../components/selection-box";
import { Connections } from "./connections";
import { Placement, snapCircle } from "./placement";

export const origin = { x: 160, y: 180 };
export const destination = { x: 480, y: 180 };
const position = (point: Point) => ({ left: point.x / 6.4 + "%", top: point.y / 3.6 + "%" });
const disc = "absolute aspect-square w-[var(--disc)] -translate-1/2 rounded-full";

export function Slide({
  step,
  frame,
  placement,
  fill,
  place,
  diameter,
  start,
  end,
  update,
  next,
  playing,
  shadows,
  progress,
}: {
  progress: number;
  step: Step;
  frame: number;
  placement: Point;
  fill: string;
  place: (point: Point, diameter: number) => void;
  diameter: number;
  start: Point;
  end: Point;
  update: (point: Point) => void;
  next: () => void;
  playing: boolean;
  shadows: boolean;
}) {
  const cursor = useRef<(Point & { bypass: boolean }) | undefined>(undefined);
  const drag = useRef<(Point & { point: Point }) | null>(null);
  const [guides, setGuides] = useState<ReturnType<typeof snapCircle>>();
  const placing = step === "place" || step === "draw";
  const moving = step === "move";
  const phase = eased({ ease: "ease" }, progress);
  const connecting = connectionSteps.includes(step);
  const timing = step === "motion" || step === "duration";
  const toggle = step === "hide" || step === "show";
  const off = step === "show" || (frame === 2 && (step === "showFrame" || step === "compare"));
  const first = frame === 0 || ["templates", "animation"].includes(step);
  const previous = frame >= 2 ? end : start;
  const replay = step === "play" && (playing || progress > 0);
  const point = replay
    ? { x: start.x + (end.x - start.x) * phase, y: start.y + (end.y - start.y) * phase }
    : first ? start : end;
  const shadow = shadows && !replay && !first && !connecting
    && (point.x !== previous.x || point.y !== previous.y || off);
  const template = step === "templates";
  const overlay = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const paper = overlay.current;
    if (!paper) return;
    const resize = () => setZoom(paper.clientWidth / 640);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(paper);
    return () => observer.disconnect();
  }, [step]);
  const blank = ["slide", "place"].includes(step);
  const label = STRINGS.tutorial[step];

  const trackCursor = (e: React.PointerEvent) => {
    if (step !== "slide" && step !== "place" && step !== "circle") return;
    cursor.current = { x: e.clientX, y: e.clientY,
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
      className="lesson-canvas relative left-1/2 w-[calc(100vw-48px)] -translate-x-1/2 touch-none overflow-hidden"
    >
      {step === "place" && <Placement step={step} place={place} cursor={cursor.current} />}
      {connecting && <Connections step={step} point={point} diameter={diameter} fill={fill} next={next} />}
      {!blank && !connecting && <div ref={overlay} data-fit={!["circle", "draw", "templates", "animation", "present"].includes(step) || undefined}
        className={`lesson-slide absolute aspect-video overflow-hidden border border-slide-edge bg-slide ${
          step === "frame" ? "motion-safe:animate-[fit-slide_380ms_ease-out_both]" :
          step === "circle" ? "motion-safe:animate-[reveal-slide_220ms_ease-out_both]" : ""
        }`}>
        {step === "draw" && <Placement step={step} place={place} cursor={cursor.current} />}
        {shadow && (
          <span className={disc + " bg-slide-label/20"} style={position(previous)} />
        )}
        {!placing && step !== "circle" && (
          <button
            disabled={!moving && !toggle}
            data-gesture={toggle ? "click" : moving ? step : undefined}
            aria-label={moving || toggle ? label : STRINGS.editor.circle}
            className={disc + " bg-circle " + (toggle ? "cursor-pointer " : "enabled:cursor-grab enabled:active:cursor-grabbing ")
              + (off ? "border border-dashed border-tool-active/50" : "")}
            style={{ ...position(point), backgroundColor: off ? "transparent" : fill }}
            onClick={(e) => {
              if (toggle || !e.detail) next();
            }}
            onPointerDown={(e) => {
              if (e.button || !e.isPrimary || !moving) return;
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
              const preview = snapCircle({ x: p.x * 3, y: p.y * 3 }, diameter * 3, 1 / (3 * scale),
                e[SHORTCUTS.components.canvas.bypassDragSnap], guides?.snap);
              if (preview.snap) alignmentFeedback(preview.snap, guides?.snap);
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
        {template && <svg viewBox="0 0 640 360" aria-hidden
          className="pointer-events-none absolute inset-0 w-full [&_*]:pointer-events-none!">
          <SelectionBox selected zoom={zoom} item={{ id: "circle", kind: "object", content: { kind: "circle" },
            x: start.x - diameter / 2, y: start.y - diameter / 2, width: diameter, height: diameter }} />
        </svg>}
        {shadow && <svg viewBox="0 0 640 360" className="pointer-events-none absolute inset-0 w-full text-tool-active">
          {(timing || Math.hypot(point.x-previous.x, point.y-previous.y) * zoom > 8) &&
            <g data-gesture={step === "motion" ? "click" : undefined} data-edge={STRINGS.animation.motion}
              className={timing ? "cursor-pointer" : "opacity-35"} onClick={step === "motion" ? next : undefined}>
              <EdgeStroke start={previous} end={point} zoom={zoom} motion="circle" interactive={step === "motion"}
                open={step === "duration"} path={`M${previous.x} ${previous.y} L${point.x} ${point.y}`} />
            </g>}
        </svg>}
        {step === "move" && guides?.snap && (
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1920 1080">
            <AlignmentGuides snap={guides.snap} box={guides.box} zoom={guides.zoom} />
          </svg>
        )}
      </div>}
    </div>
  );
}
