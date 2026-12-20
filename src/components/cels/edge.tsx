import { useLayoutEffect, useRef, useState, type ReactNode, type ComponentPropsWithRef } from "react";
import { createPortal } from "react-dom";
import { Link2, Trash2, Unlink } from "lucide-react";
import { useHotkeys } from "react-hotkeys-hook";
import { SHORTCUTS } from "../../shotcuts.js";
import { STRINGS } from "../../assets/strings.js";
import type { Point } from "../../api/scene";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection } from "../../api/slides";
import { EdgeStroke } from "./edge-stroke";
import { setDesk } from "../../api/cels/studio";

type Props = {
  start: Point; end: Point; zoom: number; offset?: number; curved?: boolean;
  attachment?: string; label: string; children?: ReactNode; remove: () => void;
};

export function Edge({ attachment, start, end, zoom, offset = 0, curved = false, label, children, remove }: Props) {
  const x = (end.x - start.x) * zoom, y = (end.y - start.y) * zoom;
  const loop = Math.hypot(x, y) < 24;
  const controlY = curved ? Math.min(0, y) - Math.min(Math.abs(x)/10, 72) : y/2 + 2*offset;
  const path = loop
    ? curved ? "" : `M0 0 C-34 -34 34 -34 ${x} ${y}`
    : `M0 0 Q${x/2} ${controlY} ${x} ${y}`;
  return <SelectableEdge attachment={attachment} path={path} label={label} remove={remove} fields={children}
    transform={`translate(${start.x} ${start.y}) scale(${1/zoom})`}
    start={{ x: 0, y: 0 }} end={{ x, y }} zoom={1}>
    <g pointerEvents="all" data-edge-button="">
      <circle r={8} className="fill-tray" stroke="currentColor" />
      <Link2 size={11} x={-5.5} y={-5.5} pointerEvents="none" />
    </g>
  </SelectableEdge>;
}

type StrokeProps = Omit<Props, "offset" | "curved"> & {
  path: string; removeLabel?: string; motion?: string; transform?: string; fields?: ReactNode; controls?: ReactNode;
};

export function SelectableEdge({ attachment, label, remove, removeLabel, path, transform, fields, controls, children, start, end, zoom, motion }: StrokeProps) {
  const dispatch = useAppDispatch();
  const tool = useAppSelector(state => state.studio.tool);
  const panel = useRef<HTMLDivElement>(null);
  const handles = useRef<SVGGElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const element = panel.current;
    const fit = () => {
      const bounds = handles.current?.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = element;
      if (bounds) {
        if (bounds.right + w + 20 < innerWidth) element.style.left = bounds.right + 12 + "px";
        else if (bounds.left > w + 20) element.style.left = bounds.left - w - 12 + "px";
        else element.style.top = Math.max(8, bounds.top > h + 20 ? bounds.top - h - 12 : bounds.bottom + 12) + "px";
      }
      if (element.getBoundingClientRect().bottom > innerHeight - 8)
        element.style.top = Math.max(8, innerHeight - h - 8) + "px";
    };
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open]);
  const unlink = () => {
    panel.current?.hidePopover();
    dispatch(setSelection([]));
    remove();
  };
  const options = { enabled: open, preventDefault: true, eventListenerOptions: { capture: true } };
  useHotkeys(SHORTCUTS.components.edge.close, e => {
    e.stopPropagation();
    panel.current?.hidePopover();
  }, options);
  useHotkeys(SHORTCUTS.components.edge.unlink, e => {
    if (e.repeat || e.isComposing || !panel.current?.matches(":popover-open")) return;
    e.stopPropagation();
    unlink();
  }, options, [remove]);
  return <g data-cel-control="" data-attachment={attachment} data-edge={label} data-selected={open} transform={transform}
    className={`cursor-pointer text-tool-active transition-opacity hover:opacity-100 ${open ? "opacity-100" : removeLabel ? "opacity-75" : "opacity-35"}`}
    onPointerDown={e => e.stopPropagation()}
    onClick={e => {
      e.stopPropagation();
      dispatch(setSelection([]));
      dispatch(setDesk({ focused: false, inspect: undefined }));
      const popover = panel.current!;
      setOpen(true);
      popover.showPopover();
      popover.style.left = Math.max(8, Math.min(e.clientX + 10, innerWidth - popover.offsetWidth - 8)) + "px";
      popover.style.top = Math.max(8, Math.min(e.clientY + 10, innerHeight - popover.offsetHeight - 8)) + "px";
    }}>
    <title>{label}</title>
    <EdgeStroke path={path} start={start} end={end} zoom={zoom} open={open} interactive={!tool}
      motion={open && controls ? undefined : motion}>
      {open && controls ? null : children}
    </EdgeStroke>
    {open && controls && <g ref={handles}>{controls}</g>}
    {createPortal(<EdgePanel ref={panel} popover="auto" label={label} removeLabel={removeLabel} unlink={unlink}
      onToggle={e => setOpen(e.newState === "open")}>
      {open && fields}
    </EdgePanel>, document.body)}
  </g>;
}

export function EdgePanel({ label, removeLabel, unlink, children, ...props }: ComponentPropsWithRef<"div"> & {
  label: string; removeLabel?: string; unlink?: () => void;
}) {
  return <div {...props} data-animation="true" data-properties="" data-cel-control="" onClick={e => e.stopPropagation()}
    className="fixed inset-auto m-0 max-h-[calc(100dvh-16px)] w-60 overflow-auto rounded-lg border border-tray-edge bg-tray p-2 text-xs text-ink shadow-tray">
    <div className="grid grid-cols-1 gap-2">
      <span className="font-medium">{label}</span>
      {children}
      <button className="control flex cursor-pointer items-center justify-center gap-1" disabled={!unlink} onClick={unlink}>
        {removeLabel ? <Trash2 size={12} /> : <Unlink size={12} />}{removeLabel ?? STRINGS.animation.unlink}
      </button>
    </div>
  </div>;
}
