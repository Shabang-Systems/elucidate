import { SHORTCUTS } from "../shotcuts.js";
import { useState } from "react";
import type { Box } from "../api/scene";
import { editScene } from "../api/slides";
import { useAppDispatch } from "../api/store";
import { STRINGS } from "../assets/strings.js";

type LabelProps = {
  id: string;
  name?: string | null;
  box: Box;
  zoom: number;
  interactive?: boolean;
};

export default function SlideLabel({ id, name, box, zoom, interactive }: LabelProps) {
  const [editing, setEditing] = useState(false);
  const dispatch = useAppDispatch();
  const label = name ?? STRINGS.editor.slideLabel;

  return (
    <foreignObject transform={`translate(${box.x} ${box.y}) scale(${1 / zoom})`}
      y={-26} width={box.width * zoom} height={22} className="text-xs font-medium text-slide-label">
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
        <button type="button" data-slide-label={id} disabled={!interactive} onClick={event => { if (!event[SHORTCUTS.components.canvas.duplicate]) setEditing(true); }}
          className="h-5 max-w-full truncate text-left enabled:pointer-events-auto enabled:cursor-text hover:text-slide-focus">
          {label}
        </button>
      )}
    </foreignObject>
  );
}
