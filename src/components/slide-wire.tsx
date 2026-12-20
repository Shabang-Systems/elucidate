import { Play, Square } from "lucide-react";
import type { PointerEvent } from "react";
import { STRINGS } from "../assets/strings.js";
import type { Point } from "../api/scene";

const labels = STRINGS.routes;

export function SlidePort({ at, begin }: { at: Point; begin: (e: PointerEvent<SVGGElement>) => void }) {
  return <g transform={`translate(${at.x} ${at.y})`} className="cursor-crosshair text-slide-focus"
    onPointerDown={e => { if (!e.button && e.isPrimary) begin(e); }}>
    <title>{labels.connect}</title>
    <circle r={8} pointerEvents="all" fill="transparent"/>
    <circle r={4} className="fill-tray" stroke="currentColor"/>
  </g>;
}

export function SlideMarker({ at, finish, marked, automatic, targeted, interactive, onClick }: {
  at: Point; finish: boolean; marked: boolean; automatic: boolean; targeted?: boolean;
  interactive: boolean; onClick: () => void;
}) {
  const Icon = finish ? Square : Play;
  const label = finish ? labels.finish : labels.start;
  return <g role={interactive ? "button" : "img"} aria-label={label} aria-pressed={marked || !!targeted}
    pointerEvents={interactive ? "all" : "none"} data-automatic={automatic}
    className="cursor-pointer text-slide-label transition-opacity hover:text-slide-focus aria-pressed:text-slide-focus data-[automatic=true]:opacity-65"
    transform={`translate(${at.x-10} ${at.y-12})`} onClick={onClick}>
    <title>{label}</title><rect width={20} height={24} fill="transparent" />
    <Icon size={13} x={3.5} y={5.5} fill={marked ? "currentColor" : "none"} />
  </g>;
}

export function Wire({ a, b, active, open }: { a: Point; b: Point; active: boolean; open?: () => void }) {
  const x = (a.x+b.x)/2, y = (a.y+b.y)/2;
  const horizontal = Math.abs(b.x-a.x) > Math.abs(b.y-a.y);
  const d = horizontal ? `M${a.x} ${a.y} C${x} ${a.y} ${x} ${b.y} ${b.x} ${b.y}`
    : `M${a.x} ${a.y} C${a.x} ${y} ${b.x} ${y} ${b.x} ${b.y}`;
  const angle = Math.atan2((b.y-a.y)*(horizontal?2:1),(b.x-a.x)*(horizontal?1:2))*180/Math.PI;
  return <g data-route="" onClick={open} className={`cursor-pointer transition-opacity hover:text-slide-focus hover:opacity-100 ${active ? "text-slide-focus opacity-80" : "text-slide-label opacity-30"}`}>
    <title>{labels.open}</title>
    <path d={d} stroke="currentColor" fill="none" />
    <path d="M-3 -4 L1 0 L-3 4" transform={`translate(${x} ${y}) rotate(${angle})`} stroke="currentColor" strokeWidth={1.5} fill="none" />
    {[a,b].map((p,i) => <circle key={i} cx={p.x} cy={p.y} r={2.5} fill="currentColor" />)}
    {open && <path d={d} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />}
  </g>;
}
