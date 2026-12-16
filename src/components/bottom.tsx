import { ToolMenu, type Tool } from "./ui/tool-menu";
import { STRINGS } from "../assets/strings.js";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useId, useState } from "react";
import { useShortcutScope } from "../api/useShortcutScope";
import { Tooltip } from "react-tooltip";

type BottomProps<T extends string> = {
  label: string;
  tools: readonly (Tool<T> | { label: string; options: readonly Tool<T>[] })[];
  recent: readonly T[];
  shortcuts: Record<NoInfer<T>, string>;
  active: T;
  onSelect: (id: T) => void;
};

export default function Bottom<T extends string>({ label, tools, active, recent, shortcuts, onSelect }: BottomProps<T>) {
  const tooltipId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const focus = useShortcutScope("bottom", { activate: "hover" });

  const tray = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isTauri() || !tray.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const minWidth = Math.ceil(entry.target.getBoundingClientRect().width);
      if (minWidth) void getCurrentWindow().setSizeConstraints({ minWidth }).catch(console.error);
    });
    observer.observe(tray.current, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={tray}
      {...focus}
      role="group"
      aria-label={label}
      className="absolute bottom-6 left-1/2 flex w-max -translate-x-1/2 gap-1 rounded-xl border border-tray-edge bg-tray p-1 text-tray-icon shadow-tray transition-colors duration-100 data-[shortcut-active=true]:border-scope-focus"
    >
      {tools.map(tool => {
        const group = "options" in tool ? tool : undefined;
        const { id, label, icon } = "id" in tool ? tool : tool.options.find(option => recent.includes(option.id)) ?? tool.options[0];
        const button = <button key={id}
          type="button"
          aria-haspopup={group ? "menu" : undefined}
          aria-pressed={active === id}
          aria-label={label}
          data-tooltip-id={tooltipId}
          aria-keyshortcuts={shortcuts[id]}
          data-tooltip-content={STRINGS.editor.toolHint.replace("{label}", label).replace("{key}", shortcuts[id].toUpperCase())}
          onClick={() => onSelect(id)}
          className="relative grid size-10 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-tool-hover focus-visible:outline-tool-focus aria-pressed:bg-tool-active aria-pressed:text-tool-selected"
        >
          {icon}
          {group && <span aria-hidden className="absolute top-1 right-1 size-0 border-t-[5px] border-l-[5px] border-t-current border-l-transparent" />}
        </button>;
        return group ? <ToolMenu key={group.label} {...group} recent={id} active={active}
          shortcuts={shortcuts} onSelect={onSelect} onOpenChange={setMenuOpen}>{button}</ToolMenu> : button;
      })}
      {!menuOpen && <Tooltip id={tooltipId} delayShow={300} />}
    </div>
  );
}
