import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { onionLayer, projectFilm } from "../../api/cels/acetate";
import Scene, { type Item } from "../scene";

type Props = {
  items: Item[]; before?: Item[]; after?: Item[];
  zoom: number; index: number; slide: string; ghosts: boolean;
};

function Onion({ items, zoom, future }: { items: Item[]; zoom: number; future?: boolean }) {
  const id = useId().replace(/:/g, "");
  if (!items.length) return null;
  return <g opacity={future ? 0.17 : 0.2} filter={`url(#${id})`} data-onion={future ? "after" : "before"}>
    <defs><filter id={id} colorInterpolationFilters="sRGB">
      <feFlood floodColor={future ? "var(--color-ocean)" : "var(--color-slide-label)"} />
      <feComposite in2="SourceAlpha" operator="in" />
    </filter></defs>
    <Scene items={items} zoom={zoom} ghost />
  </g>;
}

function Film({ box, zoom, direction, items }: { box: Item; zoom: number; direction: number; items: Item[] }) {
  const id = useId().replace(/:/g, "");
  const [t, setT] = useState(0);
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setT(1); return; }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const value = Math.max(0, Math.min(1, (now - start) / 150));
      setT(value);
      if (value < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  if (t === 1) return null;
  const columns = projectFilm(box, t, direction);
  const top = columns.map(c => `${c.x},${c.y}`);
  const bottom = columns.map(c => `${c.x},${c.y + box.height * c.scale}`).reverse();
  const edge = [...top, ...bottom].join(" ");
  return <g data-film="" opacity={1 - t ** 1.5}>
    <defs>
      <linearGradient id={`${id}-shine`} x1={direction > 0 ? 0 : 1} x2={direction > 0 ? 1 : 0} y1={0} y2={0.08}>
        <stop stopColor="var(--color-slide)" stopOpacity={0.04} />
        <stop offset={0.5} stopColor="var(--color-slide-edge)" stopOpacity={0.2} />
        <stop offset={0.93 - 0.36 * t} stopColor="var(--color-slide)" stopOpacity={0.62} />
        <stop offset={1} stopColor="var(--color-slide-label)" stopOpacity={0.14} />
      </linearGradient>
      <g id={id}><Scene items={items} zoom={zoom} ghost /></g>
    </defs>
    <polygon points={edge} fill={`url(#${id}-shine)`} stroke="var(--color-slide-edge)" strokeWidth={1 / zoom} />
    {items.length > 0 && columns.slice(1).map((next, i) => {
      const c = columns[i], sx = (next.x - c.x) / (next.source - c.source);
      const sy = (c.scale + next.scale) / 2;
      const clip = `${id}-slice-${i}`;
      return <g key={clip} opacity={0.42} clipPath={`url(#${clip})`}>
        <defs><clipPath id={clip}><rect x={Math.min(c.x, next.x)} width={Math.abs(c.x - next.x)}
          y={next.y} height={next.scale * box.height} /></clipPath></defs>
        <use href={`#${id}`} transform={`matrix(${sx} 0 0 ${sy} ${c.x - sx * c.source} ${(1 - sy) * (box.y + box.height / 2)})`} />
      </g>;
    })}
  </g>;
}

export function Ghosts({ items, before, after, zoom, slide, index, ghosts }: Props) {
  const previous = useRef({ slide, index });
  const [turn, setTurn] = useState(0);
  useLayoutEffect(() => {
    setTurn(previous.current.slide === slide ? Math.sign(index - previous.current.index) : 0);
    previous.current = { slide, index };
  }, [slide, index]);
  const current = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const box = current.get(slide);
  if (!box) return null;
  const past = onionLayer(before, current, slide);
  const future = onionLayer(after, current, slide);
  const distinct = onionLayer(future, new Map(past.map(item => [item.id, item])), slide);
  return <g pointerEvents="none" aria-hidden="true">
    {ghosts && <Onion items={past} zoom={zoom} />}
    {ghosts && <Onion items={distinct} zoom={zoom} future />}
    {!!turn && <Film key={index} box={box} zoom={zoom} direction={turn} items={turn > 0 ? past : future} />}
  </g>;
}
