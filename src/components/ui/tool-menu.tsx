import { useEffect, useRef, type ReactNode } from "react";
import { SHORTCUTS } from "../../shotcuts.js";

export type Tool<T extends string> = { id: T; label: string; icon: ReactNode };
type Props<T extends string> = {
  children: ReactNode;
  label: string;
  options: readonly Tool<T>[];
  active: T;
  recent: T;
  shortcuts: Record<NoInfer<T>, string>;
  onSelect: (id: T) => void;
  onOpenChange: (open: boolean) => void;
};

const keys = SHORTCUTS.components.bottom;

export function ToolMenu<T extends string>({ children, label, options, active, recent, shortcuts, onSelect, onOpenChange }: Props<T>) {
  const menu = useRef<HTMLDivElement>(null);
  const press = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const dragging = useRef(false);
  useEffect(() => { menu.current?.hidePopover(); }, [active]);

  // WebKit dismisses an auto popover before a captured pointerup.
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) menu.current?.hidePopover();
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, []);

  // Pointer capture keeps the drag alive across the gap above the tray.
  const optionAt = (x: number, y: number) => {
    const button = document.elementFromPoint(x, y)?.closest("button");
    return button && menu.current?.contains(button) ? button : null;
  };
  return <>
    <div className="relative touch-none select-none"
      onContextMenu={event => {
        event.preventDefault();
        press.current = null;
        menu.current?.showPopover();
      }}
      onKeyDown={event => {
        if (event.key !== keys.previous && event.key !== keys.next) return;
        event.preventDefault();
        menu.current?.showPopover();
      }}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        dragging.current = false;
        press.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
        event.currentTarget.querySelector("button")!.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const start = press.current;
        if (!start || event.pointerId !== start.pointer) return;
        if (!dragging.current) {
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
          dragging.current = true;
          menu.current?.showPopover();
        }
        const hovered = optionAt(event.clientX, event.clientY);
        for (const button of menu.current!.querySelectorAll("button")) {
          button.toggleAttribute("data-hovered", button === hovered);
        }
      }}
      onPointerUp={event => {
        if (press.current?.pointer !== event.pointerId) return;
        press.current = null;
        if (!dragging.current) return;
        optionAt(event.clientX, event.clientY)?.click();
        menu.current?.hidePopover();
      }}
      onLostPointerCapture={() => {
        if (press.current && dragging.current) menu.current?.hidePopover();
        press.current = null;
      }}
      onClickCapture={event => {
        if (event.detail && dragging.current) event.stopPropagation();
      }}>
      {children}
    </div>
    <div ref={menu} popover="manual" role="menu" aria-label={label}
      className="fixed inset-auto m-0 w-40 rounded-lg border border-tray-edge bg-tray p-1 text-xs text-tray-icon shadow-tray"
      onBeforeToggle={event => {
        onOpenChange(event.newState === "open");
        if (event.newState !== "open") return;
        const panel = event.currentTarget;
        const anchor = panel.previousElementSibling!.getBoundingClientRect();
        panel.querySelector("[data-hovered]")?.removeAttribute("data-hovered");
        panel.style.left = `clamp(4px, ${anchor.left + anchor.width / 2}px, 100vw - 10rem - 4px)`;
        panel.style.bottom = innerHeight - anchor.top + 8 + "px";
        if (!press.current) requestAnimationFrame(() => panel.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
      }}
      onKeyDown={event => {
        if (event.key === keys.close) {
          event.preventDefault();
          event.currentTarget.hidePopover();
          return;
        }
        if (event.key !== keys.previous && event.key !== keys.next) return;
        event.preventDefault();
        const items = Array.from(event.currentTarget.querySelectorAll("button"));
        const current = items.findIndex(item => item === event.target);
        items[(current + (event.key === keys.next ? 1 : -1) + items.length) % items.length].focus();
      }}>
      {options.map(({ id, icon, label }) => <button type="button" key={id} role="menuitemradio"
        aria-label={label} aria-checked={recent === id} aria-keyshortcuts={shortcuts[id]}
        onClick={() => { menu.current?.hidePopover(); onSelect(id); }}
        className="grid h-8 w-full cursor-pointer grid-cols-[1.25rem_1fr_1rem] items-center gap-2 rounded px-2 text-left hover:bg-tool-hover data-hovered:bg-tool-hover focus-visible:bg-tool-hover focus-visible:outline-none aria-checked:text-tool-active">
        <span className="grid size-5 place-items-center [&>svg]:size-[18px]">{icon}</span>
        <span>{label}</span>
        <kbd className="text-center font-sans font-semibold text-control-muted">{shortcuts[id].toUpperCase()}</kbd>
      </button>)}
    </div>
  </>;
}
