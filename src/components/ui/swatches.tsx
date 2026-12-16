import { transparent } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";

type Props = {
  colors: string[];
  label: string;
  value: string;
  onCancel: () => void;
  onChange: (color: string, preview?: boolean) => void;
};

export function Swatches({ colors, label, value, onChange, onCancel }: Props) {
  return <div role="group" aria-label={label} className="grid gap-1">
    <span className="font-semibold">{label}</span>
    <div className="grid max-h-20 grid-cols-9 gap-1.5 overflow-y-auto p-0.5">
      {colors.map(color => <button type="button" key={color} title={color === transparent ? STRINGS.properties.transparent : color} aria-label={color === transparent ? STRINGS.properties.transparent : color}
        aria-pressed={value === color}
        className="aspect-square cursor-pointer rounded-sm inset-ring inset-ring-control-edge ring-offset-1 hover:ring-1 hover:ring-tool-focus aria-pressed:ring-1 aria-pressed:ring-tool-active"
        style={{ background: color === transparent ? "var(--transparent-paint)" : color }}
        onPointerEnter={event => { if (!event.buttons) onChange(color, true); }}
        onPointerLeave={onCancel} onClick={() => onChange(color)} />)}
    </div>
  </div>;
}
