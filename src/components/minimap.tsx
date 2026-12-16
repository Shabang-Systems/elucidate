import { useEffect, useMemo, useRef, useState } from "react";
import { useDrag } from "@use-gesture/react";
import { activate, release } from "../api/focus";
import { finishGesture, preview } from "../api/history";
import { panBy, showMinimap, type Camera } from "../api/slides";
import { useAppDispatch } from "../api/store";
import { usePanelDismiss } from "../api/usePanelDismiss";
import { useShortcutScope } from "../api/useShortcutScope";
import { STRINGS } from "../assets/strings.js";
import type { Box } from "../api/scene";
import Scene, { type Item, type Translation } from "./scene";

type MinimapProps = {
  camera: Camera;
  home: { width: number; height: number };
  items: Item[];
  copying?: boolean;
  movingIds?: ReadonlySet<string>;
  translation?: Translation;
};

// Start with half a screen of space on either side of the original view.
function measureExtent(home: number, items: Box[], axis: "x" | "y") {
  const dimension = axis === "x" ? "width" : "height";
  let min = -home / 2;
  let max = home * 1.5;
  for (const item of items) {
    min = Math.min(min, item[axis]);
    max = Math.max(max, item[axis] + item[dimension]);
  }
  return { min, length: max - min };
}

export default function Minimap({ camera, home, items, movingIds, copying, translation }: MinimapProps) {
  const dispatch = useAppDispatch();
  const focus = useShortcutScope("minimap", { activate: "hover" });
  const map = useRef<SVGSVGElement>(null);
  const panel = usePanelDismiss<HTMLButtonElement>("minimap", showMinimap);
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const [dragBox, setDragBox] = useState<string | null>(null);

  useEffect(() => {
    const resize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  // A shortcut can dismiss the panel before pointer release.
  useEffect(() => {
    if (dragBox) return () => { dispatch(finishGesture()); };
  }, [dispatch, dragBox]);

  const { x, y, zoom } = camera;
  const view = { x: -x / zoom, y: -y / zoom, width: size.width / zoom, height: size.height / zoom };
  const extent = useMemo(() => {
    const horizontal = measureExtent(home.width, items, "x");
    const vertical = measureExtent(home.height, items, "y");
    return { x: horizontal.min, y: vertical.min, width: horizontal.length, height: vertical.length };
  }, [home, items]);
  const content = [view, extent];
  const horizontal = measureExtent(home.width, content, "x");
  const vertical = measureExtent(home.height, content, "y");
  const bounds = `${horizontal.min} ${vertical.min} ${horizontal.length} ${vertical.length}`;

  const bind = useDrag(({ first, last, xy, delta, memo }) => {
    if (last) {
      setDragBox(null);
      dispatch(release({ scope: "minimap", layer: "gesture" }));
      return;
    }

    // Freeze the projection so the map cannot rescale beneath the pointer.
    if (first) {
      const matrix = map.current?.getScreenCTM()?.inverse();
      if (!matrix) return;
      setDragBox(bounds);
      dispatch(activate({ scope: "minimap", layer: "gesture" }));
      const point = new DOMPoint(...xy).matrixTransform(matrix);
      const inside = point.x >= view.x && point.x <= view.x + view.width &&
        point.y >= view.y && point.y <= view.y + view.height;
      if (!inside) {
        dispatch(preview(panBy({
          x: size.width / 2 - x - point.x * zoom,
          y: size.height / 2 - y - point.y * zoom,
        })));
      }
      return matrix.a * zoom;
    }
    if (memo) dispatch(preview(panBy({ x: -delta[0] * memo, y: -delta[1] * memo })));
    return memo;
  }, { pointer: { keys: false } });

  return (
    <button
      ref={panel}
      {...focus}
      {...bind()}
      type="button"
      aria-label={STRINGS.editor.minimap}
      onClick={event => {
        if (event.detail === 0) dispatch(panBy({ x: -x, y: -y }));
      }}
      className="absolute bottom-6 max-[790px]:bottom-22 left-6 aspect-[3/2] w-40 max-w-[calc(50%-5.5rem)] touch-none select-none overflow-hidden rounded-lg border border-tray-edge bg-map-background shadow-tray transition-colors duration-100 data-[shortcut-active=true]:border-scope-focus"
    >
      <svg ref={map} viewBox={dragBox ?? bounds} className="absolute inset-1.5 h-[calc(100%-12px)] w-[calc(100%-12px)] cursor-crosshair overflow-visible">
        <rect
          x={horizontal.min} y={vertical.min}
          width={horizontal.length} height={vertical.length}
          className="fill-map-surface"
        />
        <g style={translation}><Scene copying={copying} items={items} movingIds={movingIds} /></g>
        <rect {...view} vectorEffect="non-scaling-stroke" className="cursor-grab fill-map-view stroke-map-edge active:cursor-grabbing" />
      </svg>
    </button>
  );
}
