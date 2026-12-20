import { STRINGS } from "../src/assets/strings.js";
import { Draggable } from "./drag";

export function Pulley({ offset, pull }: { offset: number; pull: (value: number) => void }) {
  const s = STRINGS.website;
  return <svg className="slide" viewBox="0 0 960 540" aria-label={s.pulley}>
    <path d={`M380 ${376 + offset} V134 a100 100 0 0 1 200 0 V${376 - offset}`}
      stroke="#0d1821" strokeWidth="9" fill="none" />
    <circle cx="480" cy="134" r="76" fill="#e7f0f7" stroke="#0d1821" strokeWidth="30"/>
    <circle cx="480" cy="134" r="21" fill="white" stroke="#0d1821" strokeWidth="19"/>
    <circle cx="480" cy="58" r="11" fill="#a0eec0" transform={`rotate(${-offset * 180 / (Math.PI * 100)} 480 134)`}/>
    {[1,-1].map((sign, i) =>
      <Draggable key={i} at={{ x: 480 - sign * 100, y: 376 + offset * sign }} label={s.weights[i]}
        move={p => pull(Math.min(95, Math.max(-95, (p.y - 376) * sign)))}>
        <rect x="-68" y="-48" width="136" height="96" fill={i ? "#b9314f" : "#3e7cb1"} />
      </Draggable>)}
  </svg>;
}
