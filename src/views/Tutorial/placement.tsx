import { useRef, useState, type PointerEvent } from "react";
import { buildIndex, snapBox, type Snap } from "../../api/alignment";
import { slideSize, type Point } from "../../api/scene";
import { PlacementPreview } from "../../components/footprint";
import AlignmentGuides from "../../components/alignment-guides";
import { footprints, placementOrigin } from "../Editor/usePlacement";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS } from "../../shotcuts.js";

const base = { x: 0, y: 0 };
const slide = buildIndex([["slide", { ...base, ...slideSize }]]);

// Work in slide units so both placement and movement use the editor's pixel thresholds.
export function snapCircle(center: Point, diameter: number, zoom: number, bypass: boolean, prior?: Snap) {
  const item = { ...footprints.circle, width: diameter, height: diameter };
  const box = { ...item, ...placementOrigin(item, center) };
  const snap = bypass ? undefined : snapBox(box, slide, base, zoom, -1, prior, true);
  const point = snap ? { x: snap.origin.x + diameter / 2, y: snap.origin.y + diameter / 2 } : center;
  return { box, snap, point, zoom };
}

export function Placement({
  step,
  cursor,
  place,
}: {
  step: "place" | "draw";
  cursor?: Point & { zoom: number; bypass: boolean };
  place: (point: Point, diameter: number) => void;
}) {
  const circle = step === "draw";
  const width = slideSize.width * (circle ? 1 : 2);
  const height = slideSize.height * (circle ? 1 : 2);
  const initial = cursor
    ? { x: cursor.x * width / 640, y: cursor.y * height / 360 }
    : { x: width / 4, y: height / (circle ? 2 : 4) };
  const start = useRef<Point | undefined>(undefined);
  const [preview, setPreview] = useState(() => circle
    ? snapCircle(initial, footprints.circle.width, cursor?.zoom ?? 1, cursor?.bypass ?? true)
    : { box: { ...footprints.slide, ...initial }, point: initial, zoom: 1, snap: undefined });
  const track = (e: PointerEvent, down = false) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const zoom = rect.width / width;
    const p = { x: (e.clientX - rect.left) / zoom, y: (e.clientY - rect.top) * height / rect.height };
    if (down) start.current = p;
    if (!circle) return { box: { ...footprints.slide, ...p }, point: p, zoom, snap: undefined };
    const center = start.current ?? p;
    const radius = Math.hypot(p.x - center.x, p.y - center.y);
    const diameter = radius * zoom < 3 ? footprints.circle.width : 2 * radius;
    return snapCircle(center, diameter, zoom, e[SHORTCUTS.components.canvas.bypassSnap],
      preview.box.width === diameter ? preview.snap : undefined);
  };
  const origin = preview.snap?.origin ?? preview.box;
  return (
    <button
      aria-label={STRINGS.tutorial[step]}
      className="absolute inset-0 w-full touch-none cursor-crosshair overflow-hidden"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPreview(track(e, true));
      }}
      onPointerMove={(e) => {
        if (e.isPrimary) setPreview(track(e));
      }}
      onPointerCancel={(e) => {
        start.current = undefined;
        setPreview(track(e));
      }}
      onPointerUp={(e) => {
        if (!start.current || !e.isPrimary) return;
        const landing = track(e);
        start.current = undefined;
        place(landing.point, landing.box.width);
      }}
      onClick={(e) => {
        if (!e.detail) place(preview.point, preview.box.width);
      }}
    >
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${width} ${height}`}>
        <PlacementPreview x={origin.x} y={origin.y} width={preview.box.width} height={preview.box.height} circle={circle} />
        {preview.snap && <AlignmentGuides snap={preview.snap} box={preview.box} zoom={preview.zoom} />}
      </svg>
    </button>
  );
}
