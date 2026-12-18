import type { Widget } from "../../api/cels/widgets";
import { WidgetContext } from "./widget-context";
import { Widgets } from "./widgets";
import { HiddenOutline } from "./hidden-outline";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { setSelection } from "../../api/slides";
import { EmphasisMarker } from "./emphasis-fields";
import { emphasisKind, showAt } from "../../api/cels/author";
import { setDesk } from "../../api/cels/studio";
import { groupBounds } from "../../api/pivot";
import { selectGroups } from "../../api/groups";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";
import { Rotation } from "./movement";
import { TransitionEdges } from "./transition-edges";
import { Wires } from "./pins";
import type { Item } from "../scene";

type Props = {
  items: Map<string, Item>;
  before?: Item[];
  zoom: number;
  widgets?: Map<string, Widget>;
  hidden: ReadonlySet<string>;
};

export function Controls({ items, before, zoom, hidden, widgets = new Map<string, Widget>() }: Props) {
  const { slide, link, tool, visibilityTarget } = useAppSelector(state => state.studio);
  const groups = useAppSelector(selectGroups);
  const ids = useAppSelector(state => state.slides.viewport.selection.ids);
  const dispatch = useAppDispatch();
  const { owner, index, modify, transition } = useCel();
  if (link) return index && before ? <g data-cel-control="">
    <TransitionEdges key={link} items={items} before={before} zoom={zoom} />
  </g> : null;
  const surface = items.get(slide);
  const endpoints = new Map(items);
  if (surface) for (const [id,w] of widgets) endpoints.set(id, {
    id, kind: "object", x: surface.x + w.x, y: surface.y + w.y, width: 0, height: 0,
  });
  const selected = ids.length === 1 ? items.get(ids[0]) : undefined;
  const targets = visibilityTarget && (!groups.scope || groups.inside.has(visibilityTarget))
    ? groups.expand([visibilityTarget]).filter(id => {
        const item = items.get(id);
        return item?.parent === slide && (item.show !== false || hidden.has(id));
      })
    : [];
  const bounds = groupBounds(targets.map(id => items.get(id)));
  const visible = targets.some(id => items.get(id)?.show !== false);
  return <g data-cel-control="">
    {Array.from(items.values()).map(item => {
      if (item.parent !== slide || (groups.scope && !groups.inside.has(item.id))) return null;
      const { x, y, width } = item;
      const patch = transition?.changes[item.id];
      const hiddenHere = item.show === false ? hidden.has(item.id) : item.paragraphs?.includes(0);
      const emphasis = index > 0 && emphasisKind(patch?.timing);
      if (!emphasis && !hiddenHere) return null;
      return <g key={item.id} transform={`translate(${x + width} ${y})`}>
        {emphasis &&
          <EmphasisMarker key={owner + index} id={item.id} zoom={zoom} />}
        {hiddenHere && <HiddenOutline item={item} zoom={zoom} />}
      </g>;
    })}
    {selected?.content && !tool && selected.show !== false && <Rotation item={selected} zoom={zoom} />}
    {index > 0 && before && <TransitionEdges key={owner + index} items={items} before={before} zoom={zoom} />}
    <WidgetContext.Provider value={widgets}>
      <Wires items={endpoints} zoom={zoom} />
      {surface && <Widgets key={owner+index} surface={surface} zoom={zoom} items={items} />}
    </WidgetContext.Provider>
    {bounds && <g transform={`translate(${bounds.x + bounds.width} ${bounds.y}) scale(${1/zoom}) translate(10 -10)`}>
      <circle className={`stroke-tool-active ${visible ? "fill-tool-active" : "fill-tray"}`} r={3.3} />
      <circle data-show={visibilityTarget} aria-label={visible ? STRINGS.animation.hide : STRINGS.animation.reveal}
        r={8} fill="transparent" pointerEvents="all" className="cursor-pointer"
        onPointerDownCapture={e => {
          e.stopPropagation();
          if (e.button === 2) { dispatch(setSelection(targets)); dispatch(setDesk({ tool: undefined })); }
          if (!e.button) modify(a => showAt(a, owner, index, targets, !visible, e.altKey));
        }} onContextMenu={e => e.preventDefault()} />
    </g>}
  </g>;
}
