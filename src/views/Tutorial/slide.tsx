import { hub, constrainArm } from "./arm";
import { useRef, useState } from "react";
import type { Point } from "../../api/scene";
import { WidgetGlyph } from "../../components/cels/widget-point";
import { STRINGS } from "../../assets/strings.js";
import type { Step } from "./steps";

export const origin = { x: 160, y: 180 };
export const destination = { x: 480, y: 180 };
const position = (point: Point) => ({ left: point.x / 6.4 + "%", top: point.y / 3.6 + "%" });
const disc = "absolute aspect-square w-[12.5%] -translate-1/2 rounded-full";

function slidePoint(e: React.MouseEvent) {
  const box = e.currentTarget.getBoundingClientRect();
  return { x: ((e.clientX - box.left) * 640) / box.width, y: ((e.clientY - box.top) * 360) / box.height };
}

function insideSlide({ x, y }: Point) {
  return { x: Math.min(590, Math.max(50, x)), y: Math.min(310, Math.max(50, y)) };
}

export function Slide({
  step,
  start,
  end,
  update,
  next,
  playing,
  distance,
}: {
  distance: number;
  step: Step;
  start: Point;
  end: Point;
  update: (point: Point) => void;
  next: () => void;
  playing: boolean;
}) {
  const drag = useRef<(Point & { point: Point }) | null>(null);
  const [line, setLine] = useState<{ from: Point; to: Point }>();
  const placing = step === "place" || step === "draw";
  const moving = step === "move" || step === "orbit";
  const constrained = ["measure", "span", "midpoint", "lock", "orbit"].includes(step);
  const measured = constrained && step !== "measure" && step !== "span";
  const initial = ["animation", "frame", "advance"].includes(step);
  const point = initial && !playing ? start : end;
  const blank = ["slide", "place"].includes(step);
  const label = STRINGS.tutorial[step];

  return (
    <div
      className={`relative aspect-video w-full touch-none ${
        blank ? "border border-dashed border-tray-edge" : "border border-slide-edge bg-slide"
      }`}
    >
      {placing && (
        <button
          aria-label={label}
          className="absolute inset-0 cursor-crosshair"
          onClick={(e) => {
            if (step === "draw" && e.detail) {
              update(insideSlide(slidePoint(e)));
            }
            next();
          }}
        />
      )}
      {step === "play" && !playing && <span className={disc + " bg-slate-500/20"} style={position(start)} />}
      {!blank && !placing && step !== "circle" && (
        <button
          disabled={!moving}
          aria-label={moving ? label : STRINGS.editor.circle}
          className={disc + " bg-circle enabled:cursor-grab enabled:active:cursor-grabbing"}
          style={position(point)}
          key={step + playing}
          ref={(node) => {
            if (!node || !playing || node.getAnimations().length) return;
            node.animate([position(start), position(end)], { duration: 600, easing: "ease" });
          }}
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
            const x = from.point.x + (e.clientX - from.x) * scale;
            const y = from.point.y + (e.clientY - from.y) * scale;
            if (step === "orbit") {
              update(constrainArm({ x, y }, distance));
            } else update(insideSlide({ x, y }));
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerUp={(e) => {
            const from = drag.current;
            if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) next();
          }}
        />
      )}
      {step === "span" && (
        <svg
          viewBox="0 0 640 360"
          className="absolute inset-0 w-full cursor-crosshair"
          onPointerDown={(e) => {
            if (e.button || !e.isPrimary) return;
            const { x, y } = slidePoint(e);
            const from = [hub, end].find((p) => Math.hypot(x - p.x, y - p.y) < 32);
            if (!from) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setLine({ from, to: from });
          }}
          onPointerMove={(e) => {
            if (!line || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            setLine({ from: line.from, to: slidePoint(e) });
          }}
          onLostPointerCapture={() => setLine(undefined)}
          onPointerUp={(e) => {
            if (!line) return;
            const target = line.from === hub ? end : hub;
            const { x, y } = slidePoint(e);
            if (Math.hypot(target.x - x, target.y - y) < 32) next();
            setLine(undefined);
          }}
        >
          {line && (
            <line
              x1={line.from.x}
              y1={line.from.y}
              x2={line.to.x}
              y2={line.to.y}
              className="stroke-tool-active"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}
      {step === "midpoint" && (
        <button
          className="absolute size-8 -translate-1/2 cursor-pointer"
          aria-label={label}
          style={position({ x: (hub.x + end.x) / 2, y: (hub.y + end.y) / 2 })}
          onClick={next}
        />
      )}
      {constrained && (
        <div className="pointer-events-none absolute inset-0 stroke-tool-active">
          {measured && (
            <svg viewBox="0 0 640 360" className="absolute inset-0 w-full">
              <line x1={hub.x} y1={hub.y} x2={end.x} y2={end.y} vectorEffect="non-scaling-stroke" opacity=".55" />
            </svg>
          )}
          {[hub, end, ...(measured ? [{ x: (hub.x + end.x) / 2, y: (hub.y + end.y) / 2 }] : [])].map((p, i) => (
            <svg key={i} className="absolute size-5 -translate-1/2" style={position(p)} viewBox="-10 -10 20 20">
              <WidgetGlyph measure={i === 2} />
            </svg>
          ))}
        </div>
      )}
    </div>
  );
}
