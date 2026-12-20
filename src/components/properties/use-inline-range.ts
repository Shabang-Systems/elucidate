import { useEffect, useRef, useState } from "react";
import { useAppSelector } from "../../api/store";
import { formatSelection, type PaintRange, type InlineStyle } from "../inline-editor";

// Number fields and color pickers can take focus while the text range stays active.
export function useInlineRange() {
  const editing = useAppSelector(state => state.slides.viewport.selection.editing);
  const [range, setRange] = useState<PaintRange>();
  const previewing = useRef(false);
  useEffect(() => {
    if (!editing) return;
    const sync = (event: Event) => setRange((event as CustomEvent<PaintRange>).detail);
    document.addEventListener("elucidate:text-paint", sync);
    return () => {
      document.removeEventListener("elucidate:text-paint", sync);
      setRange(undefined);
      previewing.current = false;
    };
  }, [editing]);
  const selected = range?.id === editing && range?.parts.length ? range : undefined;
  const apply = (paint: InlineStyle, preview = false) => {
    if (!selected) return;
    previewing.current = preview;
    formatSelection(selected.id, { range: selected, paint, preview });
  };
  const cancel = () => {
    if (previewing.current) apply({}, true);
    previewing.current = false;
  };
  return { selected, apply, cancel };
}
