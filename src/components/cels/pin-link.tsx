import { createPortal } from "react-dom";
import { useState } from "react";
import { Link2 } from "lucide-react";
import type { Connection, Pin } from "../../api/animation";
import { propertyLink } from "../../api/cels/property-links";
import { propertyValue } from "../../api/cels/values";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { useCel } from "./use-cel";

const s = STRINGS.animation;

export function PinConnector({ pin }: { pin: Pin }) {
  const { data, index, modify } = useCel();
  const objects = useAppSelector(state => state.slides.objects);
  const [end, setEnd] = useState<{ x1:number; y1:number; x2:number; y2:number }>();
  return <button className="cursor-crosshair touch-none text-control-muted hover:text-tool-active"
    aria-label={s.linkPins} title={s.linkPins}
    onPointerDown={e => {
      if (e.button) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const r = e.currentTarget.getBoundingClientRect();
      setEnd({x1:r.left+r.width/2, y1:r.top+r.height/2, x2:e.clientX, y2:e.clientY});
    }}
    onLostPointerCapture={() => setEnd(undefined)}
    onPointerUp={e => {
      if (!end) return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-pin]")?.getAttribute("data-pin");
      const to = data.handles.find(h => h.id === target);
      if (!to) return;
      const next = propertyLink(data, index, objects, pin, to);
      if (next) modify((_, step) => { step.connect.push(next); });
    }}>
    <Link2 size={13}/>
    {end && createPortal(<svg data-animation="true" className="pointer-events-none fixed inset-0 z-50 h-full w-full text-tool-active">
      <line {...end} stroke="currentColor" strokeDasharray="3 3"/>
    </svg>, document.body)}
  </button>;
}

export function PinRelationship({ link }: { link: Connection }) {
  const { modify } = useCel();
  const item = useAppSelector(state => state.slides.objects[link.source]);
  if (!item || typeof propertyValue(item,link.property) !== "number") return null;
  const update = (patch: Partial<Connection>) => modify((_, step) => {
    const next = { ...link, ...patch };
    if (next.factor === undefined) delete next.factor;
    step.connect = step.connect.filter(l => l.id !== link.id);
    step.connect.push(next);
  });
  return <>
    <label className="flex items-center gap-2"><input className="accent-tool-active" type="checkbox"
      checked={link.factor === undefined} onChange={e => update({factor:e.target.checked ? undefined : 1})}/>{s.reversible}</label>
    {link.factor !== undefined && <NumberField step={0.1} icon={s.factor} label={s.factor} min={-1e6} max={1e6} value={link.factor}
      onChange={(factor, live) => { if (!live && factor) update({ factor }); }}/>}
    <NumberField icon={s.offset} label={s.offset} min={-1e6} max={1e6} value={link.offset}
      onChange={(offset, live) => { if (!live) update({ offset }); }}/>
  </>;
}
