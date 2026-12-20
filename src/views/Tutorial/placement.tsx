import { alignmentFeedback } from "../../api/haptics";
import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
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
  cursor?: Point & { bypass: boolean };
  place: (point: Point, diameter: number) => void;
}) {
  const circle = step === "draw";
  const surface = useRef<HTMLButtonElement>(null);
  const start = useRef<Point | undefined>(undefined);
  const [preview, setPreview] = useState(() => circle
    ? snapCircle({ x: slideSize.width / 4, y: slideSize.height / 2 }, footprints.circle.width, 1, true)
    : { box: footprints.slide, point: { x: 25, y: 25 }, zoom: 1, snap: undefined });
  const locate = (clientX: number, clientY: number, bypass: boolean, down = false) => {
    const rect = surface.current!.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    if (!circle) {
      const point = { x: x * 100 / rect.width, y: y * 100 / rect.height };
      if (down) start.current = point;
      return { box: footprints.slide, point, zoom: 1, snap: undefined };
    }
    const zoom = rect.width / slideSize.width;
    const p = { x: x / zoom, y: y / zoom };
    if (down) start.current = p;
    const center = start.current ?? p;
    const radius = Math.hypot(p.x - center.x, p.y - center.y);
    const diameter = radius * zoom < 3 ? footprints.circle.width : 2 * radius;
    return snapCircle(center, diameter, zoom, bypass, preview.box.width === diameter ? preview.snap : undefined);
  };
  const track = (e: PointerEvent, down = false) =>
    locate(e.clientX, e.clientY, e[SHORTCUTS.components.canvas.bypassSnap], down);
  // A shortcut can activate placement without a new pointer event. Rebase the
  // last window coordinate onto the slide in its actual dropped position.
  useLayoutEffect(() => {
    if (!cursor) return;
    const rect = surface.current!.getBoundingClientRect();
    if (cursor.x < rect.left || cursor.x > rect.right || cursor.y < rect.top || cursor.y > rect.bottom) return;
    setPreview(locate(cursor.x, cursor.y, cursor.bypass));
  }, []);
  const last = useRef<Snap | undefined>(undefined);
  useLayoutEffect(() => {
    if (preview.snap) alignmentFeedback(preview.snap, last.current);
    last.current = preview.snap;
  }, [preview.snap]);
  const origin = preview.snap?.origin ?? preview.box;
  return (
    <button
      ref={surface}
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
      <svg viewBox="0 0 1920 1080"
        className={circle ? "pointer-events-none absolute inset-0 size-full" : "pointer-events-none absolute aspect-video w-[var(--paper)] overflow-visible"}
        style={circle ? undefined : { left: preview.point.x + "%", top: preview.point.y + "%" }}>
        <PlacementPreview x={origin.x} y={origin.y} width={preview.box.width} height={preview.box.height} circle={circle} />
        {preview.snap && <AlignmentGuides snap={preview.snap} box={preview.box} zoom={preview.zoom} />}
      </svg>
    </button>
  );
}
