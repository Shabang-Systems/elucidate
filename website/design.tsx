import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { STRINGS } from "../src/assets/strings.js";
import { Draggable, type Point } from "./drag";

const s = STRINGS.website;
export const colors = ["#3E7CB1", "#A0EEC0", "#B9314F", "#0D1821"];
export const original = [
  { x: 612, y: 156, color: 2, radius: 94 },
  { x: 777, y: 298, color: 0, radius: 147 },
  { x: 530, y: 374, color: 3, radius: 92 },
  { x: 790, y: 338, color: 1, radius: 80 },
];

export function Star() {
  return Array.from({ length: 6 }, (_, i) =>
    <rect key={i} x="-11" y="-80" width="22" height="160" transform={`rotate(${i * 30})`} />);
}

export function Selection({ radius }: { radius: number }) {
  return <g fill="white" stroke={colors[0]} strokeWidth="1.5" pointerEvents="none">
    <rect fill="none" x={-radius} y={-radius} width={radius * 2} height={radius * 2} />
    {[-radius, 0, radius].flatMap(x => [-radius, 0, radius].map(y =>
      (x || y) ? <rect key={x + "," + y} x={x - 4} y={y - 4} width="8" height="8" /> : null))}
  </g>;
}

const artwork = [
  <circle r="94" />,
  <path d="M-147 147V0a147 147 0 0 1 294 0v147h-98V0a49 49 0 0 0-98 0v147Z" />,
  <path d="M-92 92V46h46V0H0v-46h46v-46h46V92Z" />,
  <Star />,
];

export function Poster({ pieces, change }: {
  pieces: typeof original; change?: (next: typeof original) => void;
}) {
  const [selected, select] = useState(0);
  const update = (i: number, patch: Partial<Point> & { color?: number }) => {
    select(i);
    change?.(pieces.map((piece, index) => index === i ? { ...piece, ...patch } : piece));
  };
  return <>
    <svg className="slide" viewBox="0 0 960 540" aria-label={s.poster.join(" ")}>
      <text fontFamily="Arial, sans-serif" fontWeight="bold" fontSize="100" letterSpacing="-5" fill={colors[3]}>
        {s.poster.map((line, i) => <tspan key={i} x="48" y={260 + i * 89}>{line}</tspan>)}
      </text>
      {pieces.map(({ color, radius, x, y }, i) =>
        <Draggable key={i} at={{ x, y }} label={s.shapes[i]} move={change && (p => update(i, {
          x: Math.min(960 - radius, Math.max(radius, p.x)), y: Math.min(540 - radius, Math.max(radius, p.y)),
        }))}>
          <g fill={colors[color]}>{artwork[i]}</g>
        </Draggable>)}
      {change && <g transform={`translate(${pieces[selected].x} ${pieces[selected].y})`}>
        <Selection radius={pieces[selected].radius} />
      </g>}
    </svg>
    {change && <div className="tools">
      {colors.map((color, i) => <button key={i} title={s.colors[i]} aria-label={s.colors[i]}
        aria-pressed={pieces[selected].color === i} onClick={() => update(selected, { color: i })}>
        <span className="grid size-6 place-items-center rounded-full" style={{ background: color }}>
          {pieces[selected].color === i && <Check size={14} color={i === 1 ? colors[3] : "white"} />}
        </span>
      </button>)}
      <button title={s.reset} aria-label={s.reset} onClick={() => { change(original); select(0); }}><RotateCcw size={16} /></button>
    </div>}
  </>;
}
