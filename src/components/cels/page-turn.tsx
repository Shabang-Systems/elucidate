import { useId, type ReactNode } from "react";
import type { SlideEffect } from "../../api/animation";
import type { Box } from "../../api/scene";
import { PageMask } from "./page-mask";
import { PageTiles } from "./page-tiles";

// Normalized displacement samples from 1 s PowerPoint transitions at 30 fps.
const cover = [0,.031,.135,.281,.448,.615,.760,.854,.906,.938,.964,.979,.990,1,1,1];
const pull = [0,.010,.068,.224,.594,.859,.958,1,1,1,1,1,1,1,1,1];

function displacement(samples: number[], t: number) {
  const i = t * (samples.length - 1), start = Math.floor(i);
  return samples[start] + (samples[Math.ceil(i)] - samples[start]) * (i-start);
}

type Props = { box: Box; effect: SlideEffect & { t: number }; before: ReactNode; after: ReactNode };

export function PageTurn({ box, effect, before, after }: Props) {
  const id = useId().replace(/:/g, "");
  const { x, y, width: w, height: h } = box;
  const { kind, dir = "l", t } = effect;
  if (t <= 0 || t >= 1) return <>{t <= 0 ? before : after}</>;
  const clip = 'url(#' + id + ')';
  const source = <g clipPath={clip}>{before}</g>;
  const target = <g clipPath={clip}>{after}</g>;
  let pages;
  if (kind === "push" || kind === "cover" || kind === "pull") {
    const dx = dir.includes("l") ? -w : dir.includes("r") ? w : 0;
    const dy = dir.includes("u") ? -h : dir.includes("d") ? h : 0;
    const p = kind === "cover" ? displacement(cover,t) : kind === "pull" ? displacement(pull,t) : t;
    const leave = <g transform={`translate(${dx*p} ${dy*p})`}>{source}</g>;
    const enter = <g transform={`translate(${dx*(p-1)} ${dy*(p-1)})`}>{target}</g>;
    pages = kind === "pull" ? <>{target}{leave}</> : <>{kind === "push" ? leave : source}{enter}</>;
  } else if (kind === "flash") {
    // A short exposure ramp, a white peak, then a slower recovery.
    // Raise black as well as gain so even dark slides flash.
    const exposure = Math.max(0, t < .1125 ? 5.4*t : (.9-t)/.74);
    const lift = Math.max(0, exposure - (t < .1125 ? .07 : .02));
    const gain = 1 + 2.8*exposure;
    pages = <>
      <filter id={id+"flash"} colorInterpolationFilters="sRGB">
        <feComponentTransfer>
          <feFuncR type="linear" slope={gain} intercept={lift} />
          <feFuncG type="linear" slope={gain} intercept={lift} />
          <feFuncB type="linear" slope={gain} intercept={lift} />
        </feComponentTransfer>
      </filter>
      <g filter={`url(#${id}flash)`}>{t < .21 ? source : target}</g>
    </>;
  } else if (kind === "newsflash") {
    const cx = x+w/2, cy = y+h/2;
    pages = <>{source}<g opacity={Math.min(1, t*5)} transform={`translate(${cx} ${cy}) rotate(${396*(1-t)}) scale(${t}) translate(${-cx} ${-cy})`}>{target}</g></>;
  } else if (kind === "comb" || kind === "checker" || kind === "blinds") {
    pages = <PageTiles box={box} effect={effect} before={source} after={target} />;
  } else {
    const reverse = kind === "zoom" && dir === "in";
    pages = <>{reverse ? target : source}
      <mask id={id+"m"} maskUnits="userSpaceOnUse" x={x} y={y} width={w} height={h}>
        <g fill="white" transform={`translate(${x} ${y})`}><PageMask box={box} effect={effect} /></g>
      </mask>
      <g mask={`url(#${id}m)`}>{reverse ? source : target}</g>
    </>;
  }
  return <>
    <clipPath id={id}><rect x={x} y={y} width={w} height={h} /></clipPath>
    <g clipPath={clip}>{pages}</g>
  </>;
}
