import { useHotkeys } from "react-hotkeys-hook";
import { SHORTCUTS } from "../../shotcuts.js";
import { createPortal } from "react-dom";
import { Trash2, X } from "lucide-react";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";
import { Property } from "./property";
import type { Widget } from "../../api/cels/widgets";
const s = STRINGS.animation;

export function WidgetPanel({ id, widget, close }: { id: string; widget: Widget; close: () => void }) {
  const { modify } = useCel();
  const measure = widget.widget === "measure";
  const removeControl = () => {
    modify((a) => {
      const remove = new Set([id]);
      for (const t of Object.values(a.transitions))
        for (const [key, p] of Object.entries(t.changes)) if (p.a === id || p.b === id) remove.add(key);
      for (const t of Object.values(a.transitions)) {
        for (const key of remove) delete t.changes[key];
        t.connect = t.connect.filter((c) => !remove.has(c.source) && !remove.has(c.target));
      }
      a.handles = a.handles.filter((h) => !remove.has(h.object));
    });
    close();
  };
  const options = {
    preventDefault: true,
    eventListenerOptions: { capture: true },
    ignoreEventWhen: (event: KeyboardEvent) => event.isComposing || event.defaultPrevented || event.repeat,
  };
  useHotkeys(
    SHORTCUTS.components.widget.remove,
    (event) => {
      event.stopPropagation();
      removeControl();
    },
    options,
    [removeControl],
  );
  useHotkeys(
    SHORTCUTS.components.widget.close,
    (event) => {
      event.stopPropagation();
      close();
    },
    options,
    [close],
  );
  return createPortal(
    <>
      {measure && (
        <div
          data-animation="true"
          className="pointer-events-none fixed top-10 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-1.5 text-xs font-medium text-control-muted shadow-tray"
        >
          {s.lockMeasure}
        </div>
      )}
      <div
        data-animation="true"
        data-properties=""
        data-cel-control=""
        className="fixed top-6 right-6 z-50 grid w-56 gap-2 rounded-lg border border-tray-edge bg-tray p-2 text-xs shadow-tray"
      >
        <div className="flex justify-between font-medium">
          {measure ? s.measure : s.handle}
          <button
            className="ml-auto mr-2 cursor-pointer text-control-muted"
            title={s.removeWidget}
            aria-label={s.removeWidget}
            onClick={removeControl}
          >
            <Trash2 size={13} />
          </button>
          <button className="cursor-pointer" aria-label={s.closeWidget} onClick={close}>
            <X size={14} />
          </button>
        </div>
        {(measure ? ["distance", "angle"] : ["x", "y"]).map((path) => (
          <Property key={path} id={id} path={path} />
        ))}
      </div>
    </>,
    document.body,
  );
}
