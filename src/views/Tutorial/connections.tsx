import { useLayoutEffect, useRef, useState } from "react";
import { snapLink } from "../../api/cels/links";
import type { Point } from "../../api/scene";
import { SlideMarker, SlidePort, Wire } from "../../components/slide-wire";
import type { Step } from "./steps";

export function Connections({ step, point, diameter, fill, next }: {
  step: Step; point: Point; diameter: number; fill: string; next: () => void;
}) {
  const surface = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [drag, setDrag] = useState<Point>();
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect));
    observer.observe(surface.current!);
    return () => observer.disconnect();
  }, []);
  const width = Math.min((size.width - 160) / 2, (size.height - 56) * 16 / 9, 460);
  const height = width * 9 / 16;
  const y = (size.height - height) / 2 + 12;
  const left = size.width / 2 - width - 40;
  const right = size.width / 2 + 40;
  const second = { id: "2", kind: "slide" as const, x: right, y, width, height };
  const a = { x: left + width + 9, y: y + height / 2 };
  const b = { x: right - 9, y: a.y };
  const connecting = step === "connect";
  const linked = !connecting && step !== "border";
  const target = (p: Point) => snapLink([second], p, 18);
  const local = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  return <svg ref={surface} className="absolute inset-0 size-full"
    onPointerMove={e => { if (drag) setDrag(local(e)); }}
    onPointerUp={e => {
      if (drag && target(local(e))) next();
      setDrag(undefined);
    }}
    onLostPointerCapture={() => setDrag(undefined)}>
    {width > 0 && <>
      {[left,right].map((x, i) => {
        const action = step === (i ? "stopHere" : "startHere");
        return <g key={i}>
          <text x={x} y={y-12} className="fill-slide-label text-xs font-medium">{i+1}</text>
          <rect data-destination={i ? "" : undefined} x={x} y={y} width={width} height={height} className="fill-slide stroke-slide-edge" />
          <g data-gesture={action ? "click" : undefined}>
            {action && <circle cx={x-12} cy={y-15.5} r={13} className="pointer-events-none fill-slide-focus/10 stroke-slide-focus" />}
            <SlideMarker at={{ x: x-12, y: y-15.5 }} finish={!!i} marked
              automatic={!linked || step === "startHere" || (!!i && step === "stopHere")}
              interactive={action} onClick={next} />
          </g>
        </g>;
      })}
      <svg x={left} y={y} width={width} height={height} viewBox="0 0 640 360">
        <circle cx={point.x} cy={point.y} r={diameter/2} fill={fill} />
      </svg>
      <rect x={right + width/2 - height/10} y={y + height*.4} width={height*.2} height={height*.2} fill={fill} />
      {step === "border" && <rect data-gesture="hover" x={left+width-6} y={y} width={12} height={height}
        fill="transparent" onPointerEnter={next} onClick={next} />}
      {connecting && <g data-gesture="connect">
        <SlidePort at={a} begin={e => {
          e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId);
          setDrag(a);
        }} />
      </g>}
      {(linked || drag) && <Wire a={a} b={drag && !target(drag) ? drag : b} active />}
    </>}
  </svg>;
}
