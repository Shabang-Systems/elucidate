import { groupBounds } from "../api/pivot";
import { handles } from "../api/selection";
import ResizeHandle from "./resize-handle";
import { useAppSelector } from "../api/store";
import { groupCommands, selectGroups } from "../api/groups";
import type { Item } from "./scene";

type Props = { selected: string[]; items: Map<string, Item>; hovered: string | null; moving?: ReadonlySet<string> };

export function GroupOutlines({ selected, items, hovered, moving }: Props) {
  const groups = useAppSelector(selectGroups);
  const { unit, members, inside, scope, direct } = groups;
  const { zoom, marquee } = useAppSelector(state => state.slides.viewport);
  const active = new Set(direct ? [groupCommands(groups, selected).ungroup] : selected.map(id => unit.get(id)));
  const visible = new Set([...active, scope, hovered ? unit.get(hovered) : undefined]);
  return [...(direct ? members.keys() : visible)].map(key => {
    if (!key) return null;
    const ids = key === scope ? [...inside] : members.get(key) ?? [];
    const box = groupBounds(ids.map(id => items.get(id)));
    if (!box) return null;
    const focused = active.has(key);
    const highlight = hovered === key || !!hovered && items.get(hovered)?.groups?.includes(key);
    const pad = direct ? 5 / zoom : 0;
    const resizing = focused && active.size === 1 && !marquee && !moving && ids.every(id => items.has(id));
    return <g key={key} pointerEvents="none"
      style={{ transform: moving?.has(ids[0]) ? "translate(var(--drag-x), var(--drag-y))" : undefined }}>
      {direct && <rect data-group-edge={key} x={box.x-pad} y={box.y-pad}
        width={box.width+2*pad} height={box.height+2*pad} vectorEffect="non-scaling-stroke"
        stroke="transparent" strokeWidth={7} fill="none" pointerEvents="stroke" className="cursor-move" />}
      <rect data-group={key} x={box.x-pad} y={box.y-pad} width={box.width+2*pad} height={box.height+2*pad}
        opacity={!direct || focused || hovered === key ? 1 : highlight ? .5 : 0} vectorEffect="non-scaling-stroke" fill="none"
        strokeDasharray={key === scope ? "4 3" : undefined}
        className={focused || key === scope ? "stroke-object-focus" : "stroke-object-hover"} />
      {resizing && <g transform={`translate(${box.x} ${box.y}) scale(${1 / zoom})`}>
        {handles.rectangle.map(handle => <ResizeHandle key={handle} id={key} handle={handle}
          width={box.width * zoom} height={box.height * zoom} />)}
      </g>}
    </g>;
  });
}
