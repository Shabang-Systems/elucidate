import { useState, type PointerEvent } from "react";
import type { Point } from "../../api/scene";
import { PlacementPreview } from "../../components/footprint";
import { footprints, placementOrigin } from "../Editor/usePlacement";
import { STRINGS } from "../../assets/strings.js";

export function Placement({
  step,
  place,
}: {
  step: "place" | "draw";
  place: (point: Point, diameter: number) => void;
}) {
  const circle = step === "draw";
  const item = circle ? footprints.circle : footprints.slide;
  const scale = circle ? 1 : 2;
  const width = footprints.slide.width * scale,
    height = footprints.slide.height * scale;
  const [cursor, setCursor] = useState({ x: width / 4, y: height / (circle ? 2 : 4) });
  const [start, setStart] = useState<Point>();
  const point = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - box.left) * width) / box.width, y: ((e.clientY - box.top) * height) / box.height };
  };
  const size = (p: Point, pixels: number) => {
    if (!circle || !start) return item.width;
    const radius = Math.hypot(p.x - start.x, p.y - start.y);
    return (radius * pixels) / width < 3 ? item.width : 2 * radius;
  };
  const [diameter, setDiameter] = useState(item.width);
  const preview = circle ? { ...item, width: diameter, height: diameter } : item;
  return (
    <button
      aria-label={STRINGS.tutorial[step]}
      className="absolute inset-0 w-full touch-none cursor-crosshair overflow-hidden"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setStart(point(e));
        setCursor(point(e));
      }}
      onPointerMove={(e) => {
        if (!e.isPrimary) return;
        setCursor(point(e));
        setDiameter(size(point(e), e.currentTarget.clientWidth));
      }}
      onPointerCancel={() => {
        setStart(undefined);
        setDiameter(item.width);
      }}
      onPointerUp={(e) => {
        if (!start || !e.isPrimary) return;
        place(circle ? start : point(e), size(point(e), e.currentTarget.clientWidth));
      }}
      onClick={(e) => {
        if (!e.detail) place(cursor, item.width);
      }}
    >
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${width} ${height}`}>
        <PlacementPreview
          {...placementOrigin(preview, circle && start ? start : cursor)}
          width={preview.width}
          height={preview.height}
          circle={circle}
        />
      </svg>
    </button>
  );
}
