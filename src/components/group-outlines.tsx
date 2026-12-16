import { useAppSelector } from "../api/store";
import { selectGroups } from "../api/groups";
import type { Item } from "./scene";

type Props = { selected: string[]; items: Map<string, Item>; hovered: string | null; moving?: ReadonlySet<string> };

export function GroupOutlines({ selected, items, hovered, moving }: Props) {
  const { unit, members, inside, scope } = useAppSelector(selectGroups);
  const active = new Set(selected.map(id => unit.get(id)));
  const visible = new Set([...active, scope, hovered ? unit.get(hovered) : undefined]);
  return [...visible].map(key => {
    if (!key) return null;
    const ids = key === scope ? [...inside] : members.get(key) ?? [];
    let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
    for (const id of ids) {
      const item = items.get(id);
      if (!item) continue;
      x = Math.min(x, item.x);
      y = Math.min(y, item.y);
      right = Math.max(right, item.x + item.width);
      bottom = Math.max(bottom, item.y + item.height);
    }
    if (!Number.isFinite(x)) return null;
    return <rect key={key} data-group={key} x={x} y={y} width={right - x} height={bottom - y}
      style={{ transform: moving?.has(ids[0]) ? "translate(var(--drag-x), var(--drag-y))" : undefined }}
      vectorEffect="non-scaling-stroke" fill="none" pointerEvents="none"
      strokeDasharray={key === scope ? "4 3" : undefined}
      className={active.has(key) || key === scope ? "stroke-object-focus" : "stroke-object-hover"} />;
  });
}
