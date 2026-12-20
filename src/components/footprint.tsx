import type { Item } from "./scene";

type Props = { id: string; items: Item[]; current: Map<string, Item>; zoom: number };

export function Footprint({ id, items, current, zoom }: Props) {
  const landing = items.find(item => item.id === id);
  const container = landing?.frame && items.find(item => item.id === landing.frame);
  const layout = container && container.content?.kind === "frame" ? container.content.layout : null;
  const row = layout?.direction === "row";
  return <g pointerEvents="none" data-footprint={id}>
    {items.map(({ id: key, x, y, width, height, content }) => {
      const old = current.get(key);
      const active = key === id;
      if (!active && old && x === old.x && y === old.y && width === old.width && height === old.height) return null;
      return <rect key={key} x={x} y={y} width={width} height={height}
        rx={content?.kind === "circle" ? width / 2 : content?.kind === "frame" ? content.layout.radius : 0}
        className={active ? "fill-slide-preview stroke-object-focus" : "fill-none stroke-frame-guide"}
        vectorEffect="non-scaling-stroke" strokeDasharray={active ? undefined : "3 3"} />;
    })}
    {container && layout && landing && <>
      <rect x={container.x} y={container.y} width={container.width} height={container.height}
        rx={layout.radius} className="fill-none stroke-object-hover" vectorEffect="non-scaling-stroke" />
      <line x1={landing.x} y1={landing.y} x2={landing.x + (row ? 0 : landing.width)}
        y2={landing.y + (row ? landing.height : 0)} strokeWidth={2 / zoom} strokeLinecap="round" className="stroke-object-focus" />
    </>}
  </g>;
}

export function PlacementPreview({x,y,width,height,circle}: {x:number;y:number;width:number;height:number;circle:boolean}) {
  return <rect x={x} y={y} width={width} height={height} rx={circle ? width/2 : 0}
    vectorEffect="non-scaling-stroke" strokeDasharray="5 3" className="fill-slide-preview stroke-slide-focus" />;
}
