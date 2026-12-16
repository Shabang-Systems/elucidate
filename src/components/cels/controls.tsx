import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection } from "../../api/slides";
import { showAt } from "../../api/cels/author";
import { setDesk } from "../../api/cels/studio";
import { selectGroups } from "../../api/groups";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";
import { MotionPath, Rotation } from "./movement";
import { TransitionEdges } from "./transition-edges";
import { Wires } from "./pins";
import type { Item } from "../scene";

export function Controls({ items, before, zoom }: { items: Map<string, Item>; before?: Item[]; zoom: number }) {
  const { slide, tool } = useAppSelector(state => state.studio);
  const groups = useAppSelector(selectGroups);
  const ids = useAppSelector(state => state.slides.viewport.selection.ids);
  const dispatch = useAppDispatch();
  const { owner, index, modify } = useCel();
  const selected = ids.length === 1 ? items.get(ids[0]) : undefined;
  const previous = before?.find(i => i.id === selected?.id);
  return <g data-cel-control="">
    {Array.from(items.values()).map(item => {
      if (item.parent !== slide || (groups.scope && !groups.inside.has(item.id))) return null;
      return <g key={item.id} transform={`translate(${item.x + item.width} ${item.y}) scale(${1/zoom}) translate(10 -10)`}>
        <circle className={`stroke-tool-active ${item.show !== false ? "fill-tool-active" : "fill-tray"}`} r={3.3} />
        <circle data-show={item.id} aria-label={item.show !== false ? STRINGS.animation.hide : STRINGS.animation.reveal}
          r={8} fill="transparent" pointerEvents="all" className="cursor-pointer"
          onPointerDownCapture={e => {
            e.stopPropagation();
            if (e.button === 2) { dispatch(setSelection([item.id])); dispatch(setDesk({ tool: undefined })); }
            if (!e.button) modify(a => showAt(a, owner, index, item.id, item.show === false, e.altKey));
          }} onContextMenu={e => e.preventDefault()} />
      </g>;
    })}
    {selected?.content && !tool && selected.show !== false && <Rotation item={selected} zoom={zoom} />}
    {selected?.content && previous && tool === "motion" && <MotionPath item={selected} previous={previous} zoom={zoom} />}
    {index > 0 && before && <TransitionEdges key={owner + index} items={items} before={before} zoom={zoom} />}
    <Wires items={items} zoom={zoom} />
  </g>;
}
