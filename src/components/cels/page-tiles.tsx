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
  return <>
    <defs><g id={id+"a"}>{before}</g><g id={id+"b"}>{after}</g></defs>
    {comb ? <use href={"#"+id+"a"} /> : <rect x={x} y={y} width={width} height={height} fill="black" />}
    {Array.from({length:rows*cols}, (_,i) => {
      const col = i%cols, row = Math.floor(i/cols);
      const left = x+col*w, top = y+row*h;
      const clip = id+"tile"+i;
      const region = <clipPath id={clip}><rect x={left} y={top} width={w} height={h} /></clipPath>;
      if (comb) {
        // Horizontal teeth start in a cascade from the bottom.
        const elapsed = vertical ? (t-.17)/.49 : (t-.30+.045*row)/.63;
        const p = Math.max(0,Math.min(1,elapsed))**2;
        const offset = ((i%2 === 0) === vertical ? 1 : -1)*(1-p);
        return <g key={i}>{region}<g clipPath={`url(#${clip})`}>
          <use href={"#"+id+"b"} x={vertical ? 0 : offset*width} y={vertical ? offset*height : 0} />
        </g></g>;
      }
      const distance = checker ? (vertical ? row/rows : col/cols)
        : Math.abs((i+.5)/(rows*cols)-.5)*2;
      const phase = Math.max(0,Math.min(1, checker ? (t-.46*distance-.055*(i%2))/.55 : (t-.36*distance)/.48));
      const cosine = Math.cos(Math.PI*phase);
      const size = Math.abs(cosine)**(checker ? 1 : .56);
      const sx = vertical !== checker ? size : 1, sy = vertical !== checker ? 1 : size;
      return <g key={i} opacity={.45+.55*size}
        transform={`translate(${(left+w/2)*(1-sx)} ${(top+h/2)*(1-sy)}) scale(${sx} ${sy})`}>
        {region}<use clipPath={`url(#${clip})`} href={"#"+id+(cosine>0 ? "a" : "b")} />
      </g>;
    })}
  </>;
}
