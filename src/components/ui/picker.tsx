import { useId, useState, type ReactNode } from "react";

type Props = {
  label: string;
  trigger: ReactNode;
  className: string;
  children: ReactNode;
  onOpen?: () => void;
  onClose?: () => void;
};

// Native popovers provide Escape, outside dismissal and a top layer above scroll containers.
export function Picker({ label, trigger, className, children, onOpen, onClose }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={className} aria-label={label} title={label} popoverTarget={id}>
      {trigger}
    </button>
    <div id={id} popover="auto" tabIndex={-1} aria-label={label}
      className="fixed outline-none inset-auto m-0 max-h-[calc(100dvh-1.5rem)] w-60 overflow-auto overscroll-contain rounded-lg border border-tray-edge bg-tray p-2 text-xs text-tray-icon shadow-tray"
      onBeforeToggle={event => {
        setOpen(event.newState === "open");
        if (event.newState === "closed") return onClose?.();
        const panel = event.currentTarget;
        const tray = (panel.closest("aside") ?? panel.previousElementSibling!).getBoundingClientRect();
        const trigger = panel.previousElementSibling!.getBoundingClientRect();
        panel.style.left = Math.max(12, tray.left - 248) + "px";
        panel.style.top = Math.max(12, Math.min(trigger.top, window.innerHeight - 450)) + "px";
        onOpen?.();
        // WebKit makes the popover focusable only after beforetoggle returns.
        requestAnimationFrame(() => {
          if (panel.matches(":popover-open")) {
            (panel.querySelector<HTMLElement>('[data-picker-focus="true"]') ?? panel).focus({ preventScroll: true });
          }
        });
      }}>
      {open && children}
    </div>
  </>;
}
