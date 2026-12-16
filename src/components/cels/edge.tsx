import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link2, Unlink } from "lucide-react";
import { useHotkeys } from "react-hotkeys-hook";
import { SHORTCUTS } from "../../shotcuts.js";
import { STRINGS } from "../../assets/strings.js";
import type { Point } from "../../api/scene";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection } from "../../api/slides";
import { setDesk } from "../../api/cels/studio";

type Props = {
  start: Point; end: Point; zoom: number; offset?: number; atDestination?: boolean;
  label: string; children?: ReactNode; remove: () => void;
};

export function Edge({ start, end, zoom, offset = 0, atDestination = false, label, children, remove }: Props) {
  const dispatch = useAppDispatch();
  const tool = useAppSelector(state => state.studio.tool);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const x = (end.x - start.x) * zoom, y = (end.y - start.y) * zoom;
  const loop = Math.hypot(x, y) < 24;
  const cx = x / 2, cy = y / 2 + offset - (loop ? 25 : 0);
  let path = loop ? `M0 0 C-34 -34 34 -34 ${x} ${y}` : `M0 0 Q${cx} ${cy + offset} ${x} ${y}`;
  if (atDestination) path = loop ? "" : `M0 0 Q${cx} ${Math.min(0, y) - Math.min(Math.abs(x)/10, 72)} ${x} ${y}`;
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const element = panel.current;
    const fit = () => {
      if (element.getBoundingClientRect().bottom > innerHeight - 8)
        element.style.top = Math.max(8, innerHeight - element.offsetHeight - 8) + "px";
    };
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open]);
  const unlink = () => {
    panel.current?.hidePopover();
    remove();
  };
  useHotkeys(SHORTCUTS.components.edge.unlink, e => {
    if (!e.repeat && !e.isComposing) unlink();
  }, { enabled: open, preventDefault: true, eventListenerOptions: { capture: true } }, [remove]);
  return <g data-cel-control="" data-edge={label} transform={`translate(${start.x} ${start.y}) scale(${1/zoom})`}
    className={`cursor-pointer text-tool-active transition-opacity hover:opacity-100 ${open ? "opacity-100" : "opacity-35"}`}
    onPointerDown={e => e.stopPropagation()}
    onClick={e => {
      e.stopPropagation();
      dispatch(setSelection([]));
      dispatch(setDesk({ focused: false, inspect: undefined }));
      const popover = panel.current!;
      popover.showPopover();
      popover.style.left = Math.max(8, Math.min(e.clientX + 10, innerWidth - popover.offsetWidth - 8)) + "px";
      popover.style.top = Math.max(8, Math.min(e.clientY + 10, innerHeight - popover.offsetHeight - 8)) + "px";
    }}>
    <title>{label}</title>
    {atDestination && path && <circle r={2.5} fill="currentColor" />}
    <path d={path} fill="none" stroke="currentColor" strokeDasharray="3 3" />
    <path d={path} fill="none" stroke="transparent" strokeWidth={10} pointerEvents={tool && tool !== "connect" && tool !== "constraint" ? "none" : "stroke"} />
    <g transform={`translate(${atDestination ? x : cx} ${atDestination ? y : cy})`} pointerEvents="all" data-edge-button="">
      <circle r={8} className="fill-tray" stroke="currentColor" />
      <Link2 size={11} x={-5.5} y={-5.5} pointerEvents="none" />
    </g>
    {createPortal(<div ref={panel} popover="auto" data-animation="true" data-properties="" data-cel-control=""
      onToggle={e => setOpen(e.newState === "open")} onClick={e => e.stopPropagation()}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-16px)] w-60 overflow-auto rounded-lg border border-tray-edge bg-tray p-2 text-xs text-ink shadow-tray">
      <div className="grid gap-2">
        <span className="font-medium">{label}</span>
        {open && children}
        <button className="control flex cursor-pointer items-center justify-center gap-1" onClick={unlink}>
          <Unlink size={12} />{STRINGS.animation.unlink}
        </button>
      </div>
    </div>, document.body)}
  </g>;
}
