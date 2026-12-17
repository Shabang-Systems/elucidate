import { ScatterMask } from "./scatter-mask";
import { useId } from "react";
import type { SlideEffect } from "../../api/animation";
import type { Box } from "../../api/scene";

// The ramp travels beyond both edges so even its faint ends clear the page.
const ramp = [1,.995,.96,.87,.70,.5,.30,.13,.04,.005,0];
const stops = ramp.map((opacity, i) =>
  <stop key={i} offset={i/10} stopColor="white" stopOpacity={opacity} />);

function axis(dir: string, start: string, end: string, a: number, feather: number) {
  return dir.includes(start) ? [a,a+feather]
    : dir.includes(end) ? [1-a,1-a-feather] : [0,0];
}

type Props = { box: Box; effect: SlideEffect & { t: number } };

export function PageMask({ box: { width: w, height: h }, effect }: Props) {
  const id = useId().replace(/:/g, "");
  const { kind, dir, orient, t } = effect;
  const cx = w/2, cy = h/2, radius = Math.hypot(cx,cy);
  if (kind === "dissolve" || kind === "randomBar") {
    return <ScatterMask width={w} height={h} kind={kind} vertical={dir === "vert"} t={t} />;
  }
  if (kind === "zoom") {
    const scale = Math.max(0, (dir === "in" ? -1 : 1)*(2*t-1));
    return <rect x={cx*(1-scale)} y={cy*(1-scale)} width={w*scale} height={h*scale} />;
  }
  if (kind === "wheel" || kind === "wedge") {
    const n = kind === "wheel" ? Math.min(64, effect.spokes || 4) : 1;
    // Spokes turn in normalized slide coordinates. Wedge sweeps both
    // directions with a feathered leading edge.
    const layers = kind === "wedge" ? 20 : 1;
    const scale = kind === "wheel" ? w/h : Math.sqrt(w/h);
    const reach = Math.hypot(cx/scale,cy);
    return <g transform={`translate(${cx} ${cy}) scale(${scale} 1)`}>
      {Array.from({length:layers}, (_,i) => {
        const p = layers === 1 ? t : Math.max(0,Math.min(1,1.36*t-.36*i/layers));
        const angle = 2*Math.PI*p/n;
        if (p === 1) return <circle key={i} r={reach} opacity={1/(layers-i)} />;
        return <g key={i} opacity={1/(layers-i)} transform={`rotate(${layers === 1 ? 0 : -180*p})`}>
          {Array.from({length:n}, (_,j) => <path key={j} transform={`rotate(${360*j/n})`}
            d={`M0 0 V${-reach} A${reach} ${reach} 0 ${angle>Math.PI?1:0} 1 ${reach*Math.sin(angle)} ${-reach*Math.cos(angle)}Z`} />)}
        </g>;
      })}
    </g>;
  }
  if (kind === "circle") {
    const r = t*1.3;
    return <>
      <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={r*radius}>
        {ramp.map((opacity,i) => <stop key={i} offset={Math.max(0,1-(1-i/10)*.3/r)}
          stopColor="white" stopOpacity={opacity} />)}
      </radialGradient>
      <rect width={w} height={h} fill={`url(#${id})`} />
    </>;
  }
  const horizontal = kind === "split" && orient !== "vert";
  const parts = kind === "diamond" ? ["lu","ru","ld","rd"] :
    kind === "plus" ? ["l","r","u","d"] :
    kind === "split" ? horizontal ? ["u","d"] : ["l","r"] : [dir ?? (kind === "strips" ? "lu" : "l")];
  const feather = kind === "diamond" ? .25 : kind === "plus" ? .45 : kind === "strips" ? .66 : 1;
  const a = (1+feather)*t - feather;
  return <>{parts.map((part,i) => {
    const halfX = parts.length > 1 && /[lr]/.test(part);
    const halfY = parts.length > 1 && /[ud]/.test(part);
    const direction = kind === "split" && dir === "in" ? parts[1-i] : part;
    const [x1,x2] = axis(direction,"r","l",a,feather);
    const [y1,y2] = axis(direction,"d","u",a,feather);
    return <g key={part}>
      <linearGradient id={id+i} x1={x1} x2={x2} y1={y1} y2={y2}>{stops}</linearGradient>
      <rect x={halfX && part.includes("r") ? cx : 0} y={halfY && part.includes("d") ? cy : 0}
        width={halfX ? cx : w} height={halfY ? cy : h} fill={`url(#${id+i})`} />
    </g>;
  })}</>;
}
