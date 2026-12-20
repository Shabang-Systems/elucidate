import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { hapticTick } from "../../api/haptics";
import { STRINGS } from "../../assets/strings.js";
import { SHORTCUTS } from "../../shotcuts.js";

const { fine } = SHORTCUTS.components.numberField;
type Drag = {
  start: number; last: number; moved: boolean;
  origin: number; x: number; lastX: number; fine: boolean;
};

function truncate(n: number) {
  const scaled = n * 100;
  // Avoid losing the last digit when e.g. 1.15 scales to 114.99999999999999.
  return Math.trunc(scaled + scaled * Number.EPSILON) / 100;
}

type Props = {
  label: string;
  mixed?: boolean;
  wholeSteps?: boolean;
  step?: 1 | 0.1;
  onCancel?: () => void;
  icon?: ReactNode;
  unit?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number, preview: boolean) => void;
};

export function NumberField({ mixed, wholeSteps, step = 1, onCancel, label, icon, unit, value, min, max, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const [scrubbing, setScrubbing] = useState<number>();
  const [draft, setDraft] = useState<string | null>(null);
  // Limit display precision without changing geometry on focus and blur.
  const display = mixed ? "" : String(truncate(value));
  const clamp = (n: number) => Math.min(max, Math.max(min, truncate(n)));
  const advance = (origin: number, steps: number, precise: boolean) => {
    if (!steps) return origin;
    // Count in hundredths so resting on a tenth never skips a stop.
    const ticks = Math.round(truncate(origin) * 100);
    const stride = step * 100;
    if (precise && !wholeSteps) return clamp((ticks + steps * stride / 10) / 100);
    const base = steps > 0 ? Math.floor(ticks / stride) : Math.ceil(ticks / stride);
    return clamp((base + steps) * stride / 100);
  };
  const scrub = (event: PointerEvent<HTMLDivElement>, preview: boolean) => {
    const d = drag.current;
    if (!d) return;
    // Switch sensitivity at the last pointer position without rescaling prior movement.
    if (event[fine] !== d.fine) {
      d.fine = event[fine];
      d.origin = d.last;
      d.x = d.lastX;
    }
    d.lastX = event.clientX;
    const pixels = d.fine ? (wholeSteps ? 16 : 1) : 4;
    const steps = Math.trunc((d.lastX - d.x) / pixels);
    if (steps) d.moved = true;
    if (!preview) {
      drag.current = null;
      setScrubbing(undefined);
    }
    if (!d.moved) {
      if (!preview) input.current?.focus();
      return;
    }
    const next = advance(d.origin, steps, d.fine);
    if (next !== d.last) {
      d.last = next;
      if (preview) setScrubbing(next);
      if (!d.fine) hapticTick();
    } else if (preview) return;
    if (!preview && next === d.start && onCancel) onCancel();
    else onChange(next, preview);
  };
  return <div className="control flex min-w-0 touch-none cursor-ew-resize items-center gap-1.5 tabular-nums"
    title={STRINGS.properties.drag.replace("{label}", label)}
    onPointerDown={event => {
      if (event.button || draft !== null) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, lastX: event.clientX, fine: event[fine],
        origin: value, start: value, last: value, moved: false };
    }}
    onPointerMove={event => scrub(event, true)}
    onPointerUp={event => scrub(event, false)}
    onLostPointerCapture={() => {
      setScrubbing(undefined);
      if (drag.current?.moved) {
        if (onCancel) onCancel();
        else onChange(drag.current.start, false);
      }
      drag.current = null;
    }}>
    {icon && <span className="shrink-0 text-control-muted">{icon}</span>}
    <input ref={input} type="text" inputMode="decimal" aria-label={label} placeholder={mixed ? STRINGS.properties.mixed : undefined} value={draft ?? scrubbing ?? display}
      className="min-w-0 flex-1 cursor-inherit outline-none focus:cursor-text"
      onFocus={event => { setDraft(display); event.currentTarget.select(); }}
      onChange={event => setDraft(event.target.value)}
      onKeyDown={event => {
        if (event.key === "Escape") event.currentTarget.value = "";
        if (event.key === "Enter" || event.key === "Escape") {
          // Committing can return focus to selected text during this keydown.
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          setDraft(String(advance(draft?.trim() && Number.isFinite(Number(draft)) ? Number(draft) : value, event.key === "ArrowUp" ? 1 : -1, event[fine])));
        }
      }}
      onBlur={event => {
        const raw = event.target.value.trim();
        setDraft(null);
        const next = clamp(Number(raw));
        if (raw && raw !== display && Number.isFinite(Number(raw)) && (mixed || next !== value)) onChange(next, false);
      }} />
    {unit && !mixed && <span className="text-control-muted">{unit}</span>}
  </div>;
}
