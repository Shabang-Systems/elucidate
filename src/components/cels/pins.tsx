import { PinConnector, PinRelationship } from "./pin-link";
import { Relationship } from "./relationship";
import { useState } from "react";
import { X } from "lucide-react";
import { labelFor } from "../../api/cels/handles";
import { connections, type Pin } from "../../api/animation";
import { STRINGS } from "../../assets/strings.js";
import type { Item } from "../scene";
import type { Point } from "../../api/scene";
import { useCel } from "./use-cel";
import { Edge } from "./edge";
import { Property } from "./property";

const s = STRINGS.animation;

export function PinnedField({ pin, item, zoom }: { pin: Pin; item: Item; zoom: number }) {
  const { modify } = useCel();
  const [drag, setDrag] = useState<Point>();
  const x = pin.x + (drag?.x ?? 0) / zoom, y = pin.y + (drag?.y ?? 0) / zoom;
  return <g data-pin={pin.id} data-attachment={pin.id} data-cel-control="" transform={`translate(${item.x} ${item.y})`}>
    <path d={`M${item.width/2} ${item.height/2} L${x} ${y}`} className="stroke-object-hover" vectorEffect="non-scaling-stroke" />
    <g transform={`translate(${x} ${y}) scale(${1/zoom})`}>
      <title>{labelFor(pin.property)}</title>
      <foreignObject pointerEvents="all" x={-8} y={-20} width={174} height={40} className="overflow-visible">
        <div className="flex h-10 items-center gap-1 rounded-lg border border-tray-edge bg-tray px-1 text-xs shadow-tray">
          <div className="h-6 w-2 shrink-0 cursor-move border-x border-tray-edge"
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ x: 0, y: 0 }); }}
            onPointerMove={e => { if (drag) setDrag({ x: drag.x + e.movementX, y: drag.y + e.movementY }); }}
            onPointerUp={() => {
              if (drag) modify(a => Object.assign(a.handles.find(h => h.id === pin.id)!, { x, y }));
              setDrag(undefined);
            }} onLostPointerCapture={() => setDrag(undefined)} />
          <Property path={pin.property} id={pin.object} />
          <PinConnector pin={pin} />
          <button className="ml-auto cursor-pointer text-control-muted" aria-label={s.removePin}
            onClick={() => modify(a => { a.handles = a.handles.filter(h => h.id !== pin.id); })}><X size={12} /></button>
        </div>
      </foreignObject>
    </g>
  </g>;
}

export function Wires({ items, zoom }: { items: Map<string, Item>; zoom: number }) {
  const { data, owner, index, frames, modify } = useCel();
  const visible = new Set([owner,...frames.slice(0,index).map(f => f.id)]);
  return <>
    {connections(data, owner, index).map((link, i, active) => {
      const a = items.get(link.source), b = items.get(link.target);
      if (!a || !b) return null;
      const first = data.handles.find(h => h.owner === owner && h.object === link.source && h.property === link.property && visible.has(h.start));
      const second = data.handles.find(h => h.owner === owner && h.object === link.target && h.property === (link.targetProperty ?? link.property) && visible.has(h.start));
      const x = a.x + (first?.x ?? a.width/2), y = a.y + (first?.y ?? a.height/2);
      const endX = b.x + (second?.x ?? b.width/2), endY = b.y + (second?.y ?? b.height/2);
      const siblings = active.filter(other => other.source === link.source && other.target === link.target);
      const offset = siblings.length > 1 ? (siblings.indexOf(active[i]) - (siblings.length - 1)/2) * 17 : 0;
      return <Edge attachment={link.id} key={link.id} start={{ x, y }} end={{ x: endX, y: endY }} zoom={zoom} offset={offset}
        label={s.constraint + " · " + labelFor(link.property)}
        remove={() => modify((a, t) => {
          if (t.connect.some(c => c.id === link.id)) {
            t.connect = t.connect.filter(c => c.id !== link.id);
            for (const step of Object.values(a.transitions)) step.disconnect = step.disconnect.filter(id => id !== link.id);
          } else t.disconnect.push(link.id);
        })}>{a.content && b.content ? <PinRelationship link={link} /> : link.factor !== undefined && <Relationship link={link} />}</Edge>;
    })}
    {data.handles.map(h => {
      const item = items.get(h.object);
      return h.owner === owner && visible.has(h.start) && item && <PinnedField key={h.id} pin={h} item={item} zoom={zoom} />;
    })}
  </>;
}
