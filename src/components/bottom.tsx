import { editorCommand } from "../api/tool-menu";
import { useAppSelector } from "../api/store";
import { Presentation, DraftingCompass, Sparkles } from "lucide-react";
import { ToolMenu, type Tool } from "./ui/tool-menu";
import { SHORTCUTS } from "../shotcuts.js";
import { STRINGS } from "../assets/strings.js";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useId, useState } from "react";
import { useShortcutScope } from "../api/useShortcutScope";
import { Tooltip } from "react-tooltip";

export const buttonClass = "relative grid size-10 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-tool-hover focus-visible:outline-tool-focus aria-pressed:bg-tool-active aria-pressed:text-tool-selected";
export const trayClass = "flex gap-1 rounded-xl border border-tray-edge bg-tray p-1 shadow-tray transition-colors duration-100";
const modeKey = SHORTCUTS.views.editor.animation.replace(/(^|\+)[a-z]/g, part => part.toUpperCase());

type BottomProps<T extends string> = {
  animation?: boolean;
  toggle: () => void;
  label: string;
  tools: readonly (Tool<T> | { label: string; options: readonly Tool<T>[] })[];
  recent: readonly T[];
  shortcuts: Record<NoInfer<T>, string>;
  active: T;
  onSelect: (id: T) => void;
};

export default function Bottom<T extends string>({ animation, toggle, label, tools, active, recent, shortcuts, onSelect }: BottomProps<T>) {
  const hasSlides = useAppSelector(state => !!state.slides.order.length);
  const tooltipId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const focus = useShortcutScope("bottom", { activate: "hover" });

  const tray = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isTauri() || !tray.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const minWidth = Math.ceil(entry.target.getBoundingClientRect().width) + 12;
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
      className={`absolute bottom-6 flex w-max items-center gap-2 text-tray-icon ${animation ? "left-3 max-[909px]:bottom-21 max-[909px]:left-1/2 max-[909px]:-translate-x-1/2" : "left-1/2 -translate-x-1/2"}`}
    >
      <ModeButtons animation={animation} toggle={toggle} tooltipId={tooltipId}/>
      <div className={trayClass} data-tools="">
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
          className={buttonClass}
        >
          {icon}
          {group && <span aria-hidden className="absolute top-1 right-1 size-0 border-t-[5px] border-l-[5px] border-t-current border-l-transparent" />}
        </button>;
        return group ? <ToolMenu key={group.label} {...group} recent={id} active={active}
          shortcuts={shortcuts} onSelect={onSelect} onOpenChange={setMenuOpen}>{button}</ToolMenu> : button;
      })}
      </div>
      {!animation && <div className={trayClass}><button disabled={!hasSlides}
        className={buttonClass + " disabled:opacity-30"} aria-label={STRINGS.player.practice} data-tooltip-id={tooltipId}
        data-tooltip-content={STRINGS.editor.toolHint.replace("{label}", STRINGS.player.practice).replace("{key}", SHORTCUTS.views.editor.present[0].replace("mod+", navigator.platform.startsWith("Mac") ? "⌘" : "Ctrl+").replace("enter", "Enter"))}
        onClick={() => window.dispatchEvent(new CustomEvent(editorCommand, { detail: "present" }))}><Presentation size={20}/></button></div>}
      {!menuOpen && <Tooltip id={tooltipId} delayShow={300} />}
    </div>
  );
}

export function ModeButtons({ animation, toggle, tooltipId }: { animation?: boolean; toggle: () => void; tooltipId?: string }) {
  return (
      <div className={trayClass} role="group" aria-label={STRINGS.animation.toggle}>
        {[STRINGS.animation.design, STRINGS.animation.animate].map((label, i) => <button key={label}
          type="button" aria-pressed={!!animation === !!i} aria-label={label} aria-keyshortcuts={modeKey}
          data-tooltip-id={tooltipId}
          data-tooltip-content={STRINGS.editor.toolHint.replace("{label}", label).replace("{key}", modeKey)}
          onClick={() => { if (!!animation !== !!i) toggle(); }}
          className={buttonClass}>
          {i ? <Sparkles size={20} aria-hidden /> : <DraftingCompass size={20} aria-hidden />}
        </button>)}
      </div>
  );
}
