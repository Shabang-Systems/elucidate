import { groupBounds } from "../api/group-resize";
import { handles } from "../api/selection";
import ResizeHandle from "./resize-handle";
import { useAppSelector } from "../api/store";
import { selectGroups } from "../api/groups";
import type { Item } from "./scene";

type Props = { selected: string[]; items: Map<string, Item>; hovered: string | null; moving?: ReadonlySet<string> };

export function GroupOutlines({ selected, items, hovered, moving }: Props) {
  const { unit, members, inside, scope } = useAppSelector(selectGroups);
  const { zoom, marquee } = useAppSelector(state => state.slides.viewport);
  const active = new Set(selected.map(id => unit.get(id)));
  const visible = new Set([...active, scope, hovered ? unit.get(hovered) : undefined]);
  return [...visible].map(key => {
    if (!key) return null;
    const ids = key === scope ? [...inside] : members.get(key) ?? [];
    const box = groupBounds(ids.map(id => items.get(id)));
    if (!box) return null;
    const focused = active.has(key);
    const resizing = focused && active.size === 1 && !marquee && !moving && ids.every(id => items.has(id));
    return <g key={key} pointerEvents="none"
      style={{ transform: moving?.has(ids[0]) ? "translate(var(--drag-x), var(--drag-y))" : undefined }}>
      <rect data-group={key} {...box} vectorEffect="non-scaling-stroke" fill="none"
        strokeDasharray={key === scope ? "4 3" : undefined}
        className={focused || key === scope ? "stroke-object-focus" : "stroke-object-hover"} />
      {resizing && <g transform={`translate(${box.x} ${box.y}) scale(${1 / zoom})`}>
        {handles.rectangle.map(handle => <ResizeHandle key={handle} id={key} handle={handle}
          width={box.width * zoom} height={box.height * zoom} />)}
      </g>}
    </g>;
  });
}
