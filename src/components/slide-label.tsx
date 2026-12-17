import { SHORTCUTS } from "../shotcuts.js";
import { useState } from "react";
import type { Box } from "../api/scene";
import { editScene } from "../api/slides";
import { position } from "../api/cels/studio";
import { useAppDispatch, useAppSelector } from "../api/store";
import { STRINGS } from "../assets/strings.js";

type LabelProps = {
  id: string;
  name?: string | null;
  box: Box;
  interactive?: boolean;
};

export default function SlideLabel({ id, name, box, interactive }: LabelProps) {
  const [editing, setEditing] = useState(false);
  const dispatch = useAppDispatch();
  const frames = useAppSelector(({ studio }) => studio.base.animation?.sequences[id]);
  const current = useAppSelector(({ studio }) => position(studio, id));
  const label = name ?? STRINGS.editor.slideLabel;
  const zoom = useAppSelector(state => state.slides.viewport.zoom);
  const width = box.width * zoom;
  // Reserve a quarter for the name. Only show complete 6px squares with 3px gaps.
  const capacity = Math.max(1, Math.floor((width * 0.75 + 3) / 9));
  const total = (frames?.length ?? 0) + 1;
  const count = Math.min(total, capacity);
  const first = Math.max(0, Math.min(total - count, current - Math.floor(count / 2)));

  return (
    <foreignObject transform={`translate(${box.x} ${box.y}) scale(${1 / zoom})`}
      opacity={editing ? 1 : Math.min(1, Math.max(0, (width-120)/48))} y={-26} width={width} height={22} className="text-xs font-medium text-slide-label">
      {editing ? (
        <input data-rename autoFocus defaultValue={label} aria-label={STRINGS.editor.renameSlide}
          className="pointer-events-auto h-5 w-full rounded-sm border border-slide-focus bg-slide px-1 text-ink outline-none"
          onFocus={event => event.currentTarget.select()}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") event.currentTarget.value = label;
            if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
          }}
          onBlur={event => {
            const value = event.currentTarget.value.trim();
            if (value !== label) dispatch(editScene({ type: "renameSlide", id, name: value }));
            setEditing(false);
          }}
        />
      ) : (
        <div className="flex h-5 items-center justify-between gap-2">
          <button type="button" data-slide-label={id} disabled={!interactive} onClick={event => { if (!event[SHORTCUTS.components.canvas.duplicate]) setEditing(true); }}
            className="h-5 max-w-full truncate text-left enabled:pointer-events-auto enabled:cursor-text hover:text-slide-focus">
            {label}
          </button>
          {!!frames?.length && <span aria-label={STRINGS.animation.frame + " " + current} role="img"
            className="pointer-events-none flex shrink-0 gap-[3px]">
            {Array.from({ length: count }, (_, i) => <svg key={frames[first + i - 1]?.id ?? id}
              width="6" height="6" className="shrink-0" aria-hidden="true">
              <rect x="0.5" y="0.5" width="5" height="5" fill={first + i === current ? "currentColor" : "none"}
                className="text-tool-active"
                stroke="currentColor" strokeWidth={first + i === current ? 1 : 0.5} />
            </svg>)}
          </span>}
        </div>
      )}
    </foreignObject>
  );
}
