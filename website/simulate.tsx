import { STRINGS } from "../src/assets/strings.js";
import type { ReactNode } from "react";
import { Draggable, type Point } from "./drag";
import { Cursor } from "./example";

const s = STRINGS.website;
export const limit = 66;
export const sides = ["left", "right"] as const;

export function Pulley({ offset = 0, pull, cursor, ends, move, children }: {
  offset?: number; pull?: (value: number) => void; cursor?: number;
  ends?: Point[]; move?: (i: number, x: number, y: number) => void; children?: ReactNode;
}) {
  const dark = !!ends;
  const weights = ends ?? [{ x: 128, y: 386 + offset }, { x: 432, y: 386 - offset }];
  const [left, right] = weights;
  const ink = dark ? "#fff" : "#0d1821";
  return <div className="mechanism">
    <svg viewBox="0 0 560 654" aria-label={s.simulate}>
      <path d={`M${left.x} ${left.y} L128 176 a152 152 0 0 1 304 0 L${right.x} ${right.y}`}
        stroke={ink} strokeWidth="10" fill="none"/>
      <g transform={`translate(280 176) rotate(${(386 - left.y) * 180 / (Math.PI * 152)})`}>
        <circle r="138" fill="#3e7cb1"/>
        {Array.from({length: 8}, (_, i) => <path key={i} transform={`rotate(${i*45})`}
          d="M0 0Q-73 -76 0 -138A138 138 0 0 1 53 -127Q-31 -90 0 0" fill="#a0eec0"/>)}
        <circle r="42" fill="#0d1821"/>
        <circle r="15" fill="white"/>
      </g>
      {weights.map(({x, y}, i) =>
        <Draggable key={i} at={{ x, y: y + (i ? 91 : 89) }} label={s.weights[i]}
          move={move ? p => move(i, p.x, p.y - (i ? 91 : 89)) :
            pull && (p => pull(Math.min(limit, Math.max(-limit, (p.y - (i ? 477 : 475)) * (i ? -1 : 1)))))}>
          {i ? <circle r="91" fill={dark ? "#a0eec0" : "#3e7cb1"}/> :
            <rect x="-89" y="-89" width="178" height="178" fill="#b9314f"/>}
        </Draggable>)}
      {children}
    </svg>
    {!!cursor && <Cursor time={cursor} x={25} y={(left.y + 99) / 6.54}/>}
  </div>;
}
