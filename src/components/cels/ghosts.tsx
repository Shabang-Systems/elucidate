import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { onionLayer, projectFilm } from "../../api/cels/acetate";
import Scene, { type Item } from "../scene";

type Props = {
  items: Item[]; before?: Item[]; earlier?: Item[]; children: React.ReactNode;
  zoom: number; index: number; slide: string; ghosts: boolean;
};

function Onion({ items, zoom, depth }: { items: Item[]; zoom: number; depth: "before" | "earlier" }) {
  const id = useId().replace(/:/g, "");
  if (!items.length) return null;
  return <g opacity={depth === "before" ? 0.14 : 0.06} filter={`url(#${id})`} data-onion={depth}>
    <defs><filter id={id} colorInterpolationFilters="sRGB">
      <feFlood floodColor="var(--color-slide-label)" />
      <feComposite in2="SourceAlpha" operator="in" />
    </filter></defs>
    <Scene items={items} zoom={zoom} ghost />
  </g>;
}

function Film({ box, zoom, direction, items, children }: { box: Item; zoom: number; direction: number; items: Item[]; children: React.ReactNode }) {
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
  const landing = direction > 0;
  const lift = landing ? 1 - t : t;
  const columns = projectFilm(box, lift, 1);
  const top = columns.map(c => `${c.x},${c.y}`);
  const bottom = columns.map(c => `${c.x},${c.y + box.height * c.scale}`).reverse();
  const edge = [...top, ...bottom].join(" ");
  return <>
    <g opacity={landing && t < 1 ? 0 : 1}>{children}</g>
    {t < 1 && <g pointerEvents="none" aria-hidden="true" data-film={landing ? "cover" : "lift"} opacity={1 - lift ** 1.5}>
      <defs>
        <linearGradient id={`${id}-shine`} x1={0} x2={1} y1={0} y2={0.08}>
          <stop stopColor="var(--color-slide)" stopOpacity={0.04} />
          <stop offset={0.5} stopColor="var(--color-slide-edge)" stopOpacity={0.2} />
          <stop offset={0.93 - 0.36 * lift} stopColor="var(--color-slide)" stopOpacity={0.62} />
          <stop offset={1} stopColor="var(--color-slide-label)" stopOpacity={0.14} />
        </linearGradient>
        <g id={id}><Scene items={items} zoom={zoom} ghost /></g>
      </defs>
      <polygon opacity={lift} points={edge} fill={`url(#${id}-shine)`} stroke="var(--color-slide-edge)" strokeWidth={1 / zoom} />
      {items.length > 0 && columns.slice(1).map((next, i) => {
        const c = columns[i], sx = (next.x - c.x) / (next.source - c.source);
        const sy = (c.scale + next.scale) / 2;
        const clip = `${id}-slice-${i}`;
        return <g key={clip} clipPath={`url(#${clip})`}>
          <defs><clipPath id={clip}><rect x={Math.min(c.x, next.x)} width={Math.abs(c.x - next.x)}
            y={next.y} height={next.scale * box.height} /></clipPath></defs>
          <use href={`#${id}`} transform={`matrix(${sx} 0 0 ${sy} ${c.x - sx * c.source} ${(1 - sy) * (box.y + box.height / 2)})`} />
        </g>;
      })}
    </g>}
  </>;
}

export function Ghosts({ items, before, earlier, zoom, slide, index, ghosts, children }: Props) {
  const previous = useRef({ slide, index, items });
  const [turn, setTurn] = useState<{ direction: number; items: Item[] }>();
  useLayoutEffect(() => {
    const last = previous.current;
    if (slide !== last.slide) setTurn(undefined);
    else if (index !== last.index) {
      const direction = Math.sign(index - last.index);
      const sheet = direction > 0 ? items : last.items;
      setTurn({ direction, items: sheet.filter(item => item.parent === slide) });
    }
    previous.current = { slide, index, items };
  }, [slide, index, items]);
  const current = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const nearer = useMemo(() => new Map(before?.map(item => [item.id, item])), [before]);
  const box = current.get(slide);
  return <>
    {ghosts && <g pointerEvents="none" aria-hidden="true">
      <Onion depth="earlier" items={onionLayer(earlier, current, slide, nearer)} zoom={zoom} />
      <Onion depth="before" items={onionLayer(before, current, slide)} zoom={zoom} />
    </g>}
    {box && turn ? <Film key={index} box={box} zoom={zoom} {...turn}>{children}</Film> : children}
  </>;
}
