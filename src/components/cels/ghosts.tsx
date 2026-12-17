import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Film } from "./film";
import { onionLayer } from "../../api/cels/acetate";
import { useAppSelector } from "../../api/store";
import Scene, { type Item } from "../scene";

type Props = {
  items: Item[]; destination?: Item[]; before?: Item[]; earlier?: Item[]; children: React.ReactNode;
  zoom: number; index: number; slide: string; ghosts: boolean;
};

function Onion({ items, zoom, depth }: { items: Item[]; zoom: number; depth: "before" | "earlier" }) {
  const id = useId().replace(/:/g, "");
  if (!items.length) return null;
  return <g opacity={depth === "before" ? 0.2 : 0.02} filter={`url(#${id})`} data-onion={depth}>
    <defs><filter id={id} colorInterpolationFilters="sRGB">
      <feFlood floodColor="var(--color-slide-label)" />
      <feComposite in2="SourceAlpha" operator="in" />
    </filter></defs>
    <Scene items={items} zoom={zoom} ghost />
  </g>;
}

export function Ghosts({ items, destination, before, earlier, zoom, slide, index, ghosts, children }: Props) {
  const manual = useAppSelector(state => state.studio.turnSheet);
  const previous = useRef({ slide, index, items });
  const [turn, setTurn] = useState<{ direction: number; items: Item[]; underneath: Item[] }>();
  useLayoutEffect(() => {
    const last = previous.current;
    if (!manual || slide !== last.slide) setTurn(undefined);
    else if (index !== last.index) {
      const direction = Math.sign(index - last.index);
      // The sampled sheet can arrive one render before restoreScene commits it.
      const sheet = direction > 0 ? destination ?? items : last.items;
      setTurn({
        direction, items: sheet.filter(item => item.parent === slide),
        underneath: (direction > 0 ? last.items : destination ?? items).filter(item => item.parent === slide),
      });
    }
    previous.current = { slide, index, items };
  }, [manual, slide, index, items, destination]);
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
