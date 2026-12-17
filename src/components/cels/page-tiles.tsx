import { blindFaces, checkerFace } from "./tile-projection";
import { useId, type ReactNode } from "react";
import type { SlideEffect } from "../../api/animation";
import type { Box } from "../../api/scene";

type Props = { box: Box; effect: SlideEffect & { t: number }; before: ReactNode; after: ReactNode };

// Reuse two live page trees, including their fonts and vector definitions.
export function PageTiles({ box, effect, before, after }: Props) {
  const id = useId().replace(/:/g, "");
  const { x,y,width,height } = box;
  const { kind,dir,t } = effect;
  const vertical = dir === "vert", checker = kind === "checker", comb = kind === "comb";
  const cols = checker ? 7 : vertical ? comb ? 10 : 18 : 1;
  const rows = checker ? 5 : vertical ? 1 : comb ? 7 : 14;
  const w = width/cols, h = height/rows;
  const horizontal = vertical !== checker;
  const length = horizontal ? w : h;
  const cx = x+width/2, cy = y+height/2;
  const flat = { a: [] as string[], b: [] as string[] };
  return <>
    <defs><g id={id+"a"}>{before}</g><g id={id+"b"}>{after}</g></defs>
    {comb ? <use href={"#"+id+"a"} /> : <rect x={x} y={y} width={width} height={height} fill="black" />}
    {Array.from({length:rows*cols}, (_,i) => {
      const col = i%cols, row = Math.floor(i/cols);
      const left = x+col*w, top = y+row*h;
      const clip = id+"tile"+i;
      if (comb) {
        // Horizontal teeth start in a cascade from the bottom.
        const elapsed = vertical ? (t-.17)/.49 : (t-.30+.045*row)/.63;
        const p = Math.max(0,Math.min(1,elapsed))**2;
        const offset = ((i%2 === 0) === vertical ? 1 : -1)*(1-p);
        return <g key={i}>
          <clipPath id={clip}><rect x={left} y={top} width={w} height={h} /></clipPath>
          <g clipPath={`url(#${clip})`}>
            <use href={"#"+id+"b"} x={vertical ? 0 : offset*width} y={vertical ? offset*height : 0} />
          </g>
        </g>;
      }
      const center = horizontal ? left+w/2-cx : top+h/2-cy;
      const faces = checker ? [checkerFace(i,t,horizontal,center,length,height*1.44)]
        : blindFaces(i,rows*cols,t,length,height*1.25);
      // Clip to the projected quadrilateral. Shear the live artwork along
      // the face centerline and scale it to cover the nearer edge.
      return faces.map(({a,b,front,light}) => {
        if (a.scale === 1 && b.scale === 1) {
          flat[front ? "a" : "b"].push(`M${left} ${top}h${w}v${h}h${-w}Z`);
          return null;
        }
        const origin = horizontal ? cx : cy, cross = horizontal ? cy : cx;
        const start = horizontal ? left : top, side = horizontal ? top : left;
        const span = horizontal ? h : w;
        const scale = (b.at-a.at)/length, depth = Math.max(a.scale,b.scale);
        const shear = (side+span/2-cross)*(b.scale-a.scale)/length;
        const u = origin+a.at-scale*start;
        const v = cross+(side+span/2-cross)*a.scale-(side+span/2)*depth-shear*start;
        const matrix = horizontal ? [scale,shear,0,depth,u,v] : [depth,0,shear,scale,v,u];
        const corner = (edge: typeof a, offset: number) => {
          const along = origin+edge.at, across = cross+(side+offset-cross)*edge.scale;
          return horizontal ? [along,across] : [across,along];
        };
        const key = clip+(front ? "a" : "b");
        const points = [corner(a,0),corner(b,0),corner(b,span),corner(a,span)].join(" ");
        return <g key={key}>
          <clipPath id={key}><polygon points={points} /></clipPath>
          <g clipPath={`url(#${key})`} opacity={light}>
            <use href={"#"+id+(front ? "a" : "b")} transform={`matrix(${matrix.join(" ")})`} />
          </g>
        </g>;
      });
    })}
    {Object.entries(flat).map(([side,paths]) => paths.length ? <g key={side}>
      <clipPath id={id+"flat"+side}><path d={paths.join("")} /></clipPath>
      <use clipPath={`url(#${id}flat${side})`} href={"#"+id+side} />
    </g> : null)}
  </>;
}
