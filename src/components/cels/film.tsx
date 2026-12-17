import { useLayoutEffect, useRef, useState } from "react";
import { drawFilm } from "./draw-film";
import Scene, { type Item } from "../scene";
import { snapshot } from "./snapshot";

type Props = {
  box: Item; zoom: number; direction: number;
  items: Item[]; underneath: Item[]; children: React.ReactNode;
};

export function Film({ box, zoom, direction, items, underneath, children }: Props) {
  const surface = useRef<SVGGElement>(null);
  const page = useRef<SVGGElement>(null);
  const desk = useRef<SVGGElement>(null);
  const [phase, setPhase] = useState<"capture" | HTMLCanvasElement | "done">("capture");
  const landing = direction > 0;
  const [width] = useState(() => Math.max(1, Math.min(1024, Math.round(box.width * zoom * devicePixelRatio))));
  const height = Math.max(1, Math.round(width * box.height / box.width));
  const pad = Math.ceil(height * 0.07);
  // Swap the painted canvas and the SVG artwork in the same React commit.
  // Removing the canvas in the animation callback can expose a blank frame.
  useLayoutEffect(() => {
    if (typeof phase === "string") return;
    surface.current!.ownerSVGElement!.after(phase);
    return () => phase.remove();
  }, [phase]);

  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setPhase("done"); return; }
    const start = performance.now();
    let active = true, frame = 0;
    // WKWebView can leave a canvas inside foreignObject completely unpainted.
    // Composite beside the SVG, keeping its coordinate system for pan and zoom.
    const layer = surface.current!;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height + pad * 2;
    canvas.className = "pointer-events-none absolute left-0 top-0 origin-top-left";
    canvas.setAttribute("aria-hidden", "true");
    const ctx = canvas.getContext("2d")!;
    const style = getComputedStyle(layer);
    const paper = style.getPropertyValue("--color-slide");
    const tint = style.getPropertyValue("--color-slide-label");
    const finish = () => {
      if (!active) return;
      active = false;
      cancelAnimationFrame(frame);
      setPhase("done");
    };
    const timeout = window.setTimeout(finish, 300);
    // Text boxes measure their wrapped height in a layout effect. Give React
    // one commit to apply the final line positions before freezing either side.
    Promise.resolve().then(() => {
      if (!active) return;
      return Promise.all([page, desk].map(ref => snapshot(ref.current!, box, width, height)));
    })
      .then(layers => {
        if (!active || !layers) return;
        const [sheet, previous] = layers;
        const tick = (now: number) => {
          const t = Math.max(0, Math.min(1, (now - start) / 220));
          const lift = (1 + (landing ? 1 : -1) * Math.cos(t * Math.PI)) / 2;
          const matrix = layer.getCTM()?.translate(box.x, box.y).scale(box.width / width).translate(0, -pad);
          if (matrix) {
            const { a, b, c, d, e, f } = matrix;
            canvas.style.transform = `matrix(${a},${b},${c},${d},${e},${f})`;
          }
          drawFilm(ctx, sheet, previous, lift, paper, tint);
          if (t < 1) frame = requestAnimationFrame(tick);
          else finish();
        };
        tick(performance.now());
        if (active) setPhase(canvas);
      }).catch(finish);
    return () => { window.clearTimeout(timeout); active = false; cancelAnimationFrame(frame); };
  }, [items, underneath, width, height, landing]);
  return <>
    <g opacity={phase === "done" ? 1 : 0}>{children}</g>
    {phase !== "done" && <g ref={surface} pointerEvents="none" aria-hidden="true" data-film={landing ? "cover" : "lift"}>
      {phase === "capture" && <>
        <g opacity={landing ? 0 : 1}><g ref={page}><Scene items={items} zoom={zoom} ghost /></g></g>
        <g opacity={landing ? 1 : 0}><g ref={desk}><Scene items={underneath} zoom={zoom} ghost /></g></g>
      </>}
    </g>}
  </>;
}
