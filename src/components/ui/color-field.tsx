import { useAppDispatch, useAppSelector } from "../../api/store";
import { editScene } from "../../api/slides";
import { transparent } from "../../api/style";
import { ColorPicker } from "./color-picker";
import { useState } from "react";
import { STRINGS } from "../../assets/strings.js";
import { Picker } from "./picker";
import { ColorValues } from "./color-values";
import { Swatches } from "./swatches";

const s = STRINGS.properties;

type ColorProps = { mixed?: boolean; label: string; value: string; onChange: (color: string, preview?: boolean) => void };

function HexField({ mixed, label: hex, value, onChange }: ColorProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input aria-label={hex} title={hex} placeholder={mixed ? s.mixed : undefined} value={draft ?? (mixed ? "" : value.slice(1))} spellCheck={false}
      className="min-w-0 flex-1 font-mono text-[11px] uppercase outline-none"
      onFocus={event => event.target.select()} onChange={event => setDraft(event.target.value)}
      onKeyDown={event => {
        if (event.key === "Escape") event.currentTarget.value = "";
        if (event.key === "Enter" || event.key === "Escape") {
          // Committing can return focus to selected text during this keydown.
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      onBlur={event => {
        if (draft === null) return;
        const color = event.target.value.trim().replace(/^#/, "").toUpperCase();
        setDraft(null);
        if (color === transparent.slice(1) || color === s.transparent.toUpperCase()) onChange(transparent);
        else if (/^([0-9A-F]{3}|[0-9A-F]{6}|[0-9A-F]{8})$/.test(color)) {
          onChange("#" + (color.length === 3 ? color.replace(/./g, "$&$&") : color));
        }
      }} />
  );
}

type Props = ColorProps & { colors: string[]; onCancel: () => void };

export function ColorField({ mixed, label, value, colors, onChange, onCancel }: Props) {
  const dispatch = useAppDispatch();
  const palette = useAppSelector(state => state.slides.library?.swatches) ?? [];
  const paint = value === transparent ? "var(--transparent-paint)" : value;
  return <div className="control flex min-w-0 items-center gap-2">
    <Picker onClose={onCancel} label={label} className="size-4 shrink-0 cursor-pointer"
      trigger={<span className="block size-full rounded-sm inset-ring inset-ring-control-edge" style={{ background: mixed ? "var(--mixed-paint)" : paint }} />}>
      <div className="grid grid-cols-1 gap-3 p-1">
        <Swatches onCancel={onCancel} label={s.palette} colors={palette} onSave={colors => dispatch(editScene({ type: "swatches", colors }))} value={value} onChange={onChange} />
        <Swatches onCancel={onCancel} label={s.page} colors={[...new Set([transparent, ...colors])]} value={value} onChange={onChange} />
        <div className="grid gap-1.5 border-y border-control-edge py-2">
          <div className="flex items-center gap-1.5">
            <span className="w-8 text-[11px] font-medium text-control-muted">{s.code}</span>
            <div className="control flex min-w-0 flex-1 items-center gap-2">
              <span className="size-4 rounded-sm inset-ring inset-ring-control-edge" style={{ background: paint }} />
              <HexField label={s.code} value={value} onChange={onChange} />
            </div>
          </div>
          <ColorValues value={value} onChange={onChange} />
        </div>
        <ColorPicker value={value.slice(0, 7)} onChange={onChange} />
      </div>
    </Picker>
    <HexField mixed={mixed} label={s.hex.replace("{label}", label)} value={value} onChange={onChange} />
  </div>;
}
