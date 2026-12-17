import { useLayoutEffect, useRef, useState } from "react";
import { drawFilm } from "./draw-film";
import Scene, { type Item } from "../scene";
import { snapshot } from "./snapshot";

type Props = {
  box: Item; zoom: number; direction: number;
  items: Item[]; underneath: Item[]; children: React.ReactNode;
};

export function Film({ box, zoom, direction, items, underneath, children }: Props) {
  const surface = useRef<HTMLCanvasElement>(null);
  const page = useRef<SVGGElement>(null);
  const desk = useRef<SVGGElement>(null);
  const [phase, setPhase] = useState<"capture" | "turn" | "done">("capture");
  const landing = direction > 0;
  const [width] = useState(() => Math.max(1, Math.min(1440, Math.round(box.width * zoom * devicePixelRatio))));
  const height = Math.max(1, Math.round(width * box.height / box.width));
  const pad = Math.ceil(height * 0.07);
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setPhase("done"); return; }
    let active = true, frame = 0;
    const canvas = surface.current!;
    const ctx = canvas.getContext("2d")!;
    const style = getComputedStyle(canvas);
    const paper = style.getPropertyValue("--color-slide");
    const tint = style.getPropertyValue("--color-slide-label");
    const layers = [page, desk].map(ref => snapshot(ref.current!, box, width, height));
    Promise.all(layers).then(([sheet, previous]) => {
      if (!active) return;
      setPhase("turn");
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.max(0, Math.min(1, (now - start) / 460));
        const lift = (1 + (landing ? 1 : -1) * Math.cos(t * Math.PI)) / 2;
        drawFilm(ctx, sheet, previous, lift, paper, tint);
        if (t < 1) frame = requestAnimationFrame(tick);
        else setPhase("done");
      };
      tick(start);
    }).catch(() => { if (active) setPhase("done"); });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [items, underneath, width, height, landing]);
  return <>
    <g opacity={phase === "done" ? 1 : 0}>{children}</g>
    {phase !== "done" && <g pointerEvents="none" aria-hidden="true" data-film={landing ? "cover" : "lift"}>
      {phase === "capture" && <>
        <g opacity={landing ? 0 : 1}><g ref={page}><Scene items={items} zoom={zoom} ghost /></g></g>
        <g opacity={landing ? 1 : 0}><g ref={desk}><Scene items={underneath} zoom={zoom} ghost /></g></g>
      </>}
      <foreignObject x={box.x} y={box.y - pad * box.height / height} width={box.width} height={box.height * (1 + 2 * pad / height)}>
        <canvas ref={surface} width={width} height={height + pad * 2} className="block size-full" />
      </foreignObject>
    </g>}
  </>;
}
