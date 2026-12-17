import { Plus } from "lucide-react";
import { useState } from "react";
import { transparent } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";

type Props = {
  onSave?: (colors: string[]) => void;
  colors: string[];
  label: string;
  value: string;
  onCancel: () => void;
  onChange: (color: string, preview?: boolean) => void;
};

export function Swatches({ colors, label, value, onChange, onCancel, onSave }: Props) {
  const [menu, setMenu] = useState<{ color: string; x: number; y: number }>();
  const s = STRINGS.properties;
  return <div role="group" aria-label={label} className="grid gap-1">
    <span className="font-semibold">{label}</span>
    <div className="grid max-h-20 grid-cols-9 gap-1.5 overflow-y-auto p-0.5">
      {colors.map(color => <button type="button" key={color} title={color === transparent ? STRINGS.properties.transparent : color} aria-label={color === transparent ? STRINGS.properties.transparent : color}
        aria-pressed={value === color}
        className="aspect-square cursor-pointer rounded-full inset-ring inset-ring-control-edge ring-offset-1 hover:ring-1 hover:ring-tool-focus aria-pressed:ring-1 aria-pressed:ring-tool-active"
        style={{ background: color === transparent ? "var(--transparent-paint)" : color }}
        onContextMenu={event => {
          if (!onSave) return;
          event.preventDefault();
          onCancel();
          setMenu({ color, x: Math.min(innerWidth - 80, event.clientX), y: Math.min(innerHeight - 36, event.clientY) });

        }}
        onPointerEnter={event => { if (!event.buttons) onChange(color, true); }}
        onPointerLeave={onCancel} onClick={() => onChange(color)} />)}
      {onSave && <button type="button" title={s.addColor} aria-label={s.addColor}
        className="grid aspect-square cursor-pointer place-items-center rounded-full border border-ocean text-ocean hover:bg-control"
        onClick={() => { if (!colors.includes(value)) onSave([...colors, value]); }}><Plus size={13} /></button>}
    </div>
    {onSave && menu && <div className="fixed z-50 inset-auto m-0 rounded-md border border-tray-edge bg-tray p-1 text-xs shadow-tray"
      style={{ left: menu?.x, top: menu?.y }}>
      <button className="rounded px-2 py-1 hover:bg-control" autoFocus onMouseDown={e => e.preventDefault()} onBlur={() => setMenu(undefined)} onClick={() => {
        setMenu(undefined);
        onSave(colors.filter(color => color !== menu?.color));
      }}>{s.removeColor}</button>
    </div>}
  </div>;
}
