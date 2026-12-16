import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { Pipette } from "lucide-react";
import { useEffect, useRef } from "react";
import { STRINGS } from "../../assets/strings.js";
import { colorChannels } from "./color";

const useAppKit = isTauri() && navigator.platform.startsWith("Mac");
const label = STRINGS.properties.nativeColor;
type Props = { value: string; onChange: (color: string) => void };

export function ColorPicker({ value, onChange }: Props) {
  const active = useRef<Channel<string> | null>(null);
  const change = useRef(onChange);
  change.current = onChange;

  // The field unmounts when its popover closes or selection changes.
  useEffect(() => () => {
    if (!active.current) return;
    active.current = null;
    void invoke("color_panel", { color: null, changes: null }).catch(console.error);
  }, []);

  const content = <><Pipette size={14} />{label}</>;
  const classes = "control relative flex cursor-pointer items-center justify-center gap-2 overflow-hidden";
  if (!useAppKit) return <label className={classes}>
    {content}
    <input type="color" aria-label={label} value={value}
      className="absolute inset-0 size-full cursor-pointer opacity-0"
      onChange={event => onChange(event.target.value.toUpperCase())} />
  </label>;

  return <button type="button" className={classes} onClick={() => {
    const changes = new Channel<string>();
    active.current = changes;
    changes.onmessage = color => {
      if (active.current === changes) change.current(color);
    };
    void invoke("color_panel", { color: colorChannels(value).rgb, changes }).catch(console.error);
  }}>{content}</button>;
}
