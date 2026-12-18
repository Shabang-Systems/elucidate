import { useVisibility } from "../cels/use-visibility";
import { Eye, EyeOff, Minus } from "lucide-react";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "../cels/use-cel";
import { NumberField } from "../ui/number-field";
import { groupBounds } from "../../api/pivot";
import { groupScale, type GroupResize, type SelectionTransform } from "../../api/group-resize";
import { groupCommands, selectGroups } from "../../api/groups";
import type { Placement } from "../../api/scene";
import { editScene, previewField, previewResize } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { NumericProperty, Property } from "../cels/property";

const fields: Placement[] = ["x", "y", "width", "height", "rotation", "opacity"];

export function PlacementFields({ ids }: { ids: string[] }) {
  const { change } = useCel();
  const dispatch = useAppDispatch();
  const { enabled: animating, link } = useAppSelector(state => state.studio);
  const setVisible = useVisibility();
  const { objects, slides, viewport } = useAppSelector(state => state.slides);
  const groups = useAppSelector(selectGroups);
  const id = ids[0];
  const items = ids.map(key => objects[key]);
  const visible = items.some(item => item.show !== false);
  const mixedVisibility = visible && items.some(item => item.show === false);
  const VisibilityIcon = mixedVisibility ? Minus : visible ? Eye : EyeOff;
  const group = ids.length > 1 && groupCommands(groups, ids).ungroup;
  const sameParent = items.every(o => o?.parent === items[0]?.parent);
  const bounds = group && groupBounds(items.map(o => {
    if (sameParent || !o.parent) return o;
    const slide = slides[o.parent];
    return { ...o, x: o.x + slide.x, y: o.y + slide.y };
  }));
  const preview = viewport.resize?.edit;
  const cancel = () => dispatch(previewResize(null));
  return <div className="grid grid-cols-2 gap-1.5">
    {fields.map(field => {
      if (field !== "opacity" && (slides[id] || (ids.length > 1 && !bounds))) return null;
      if (field !== "rotation" && field !== "opacity" && items.some(o => o.frame)) return null;
      if (ids.length === 1) return <Property key={field} id={id} path={field} commit={animating ? undefined :
        value => dispatch(editScene({ type: "setPlacement", id, field, value }))} />;

      const base = field === "opacity" ? items[0].opacity ?? 1 : field === "rotation" ? items[0].rotation ?? 0 : bounds ? bounds[field] : 0;
      let value = base;
      if (preview?.type === "transformSelection" && preview.field === field) {
        value = field === "opacity" ? preview.value : base + preview.value;
      } else if (preview?.type === "resizeGroup" && bounds && (field === "width" || field === "height")) {
        value *= groupScale(bounds, preview)?.[field] ?? 1;
      }
      const mixed = field === "opacity" && !(preview?.type === "transformSelection" && preview.field === "opacity") && items.some(o => (o.opacity ?? 1) !== base);
      return <NumericProperty key={field} path={field} value={value} mixed={mixed} onCancel={cancel}
        update={(next, live) => {
          const delta = next - base;
          let edit: GroupResize | SelectionTransform;
          if (field === "width" || field === "height") {
            if (!group) return;
            edit = { type: "resizeGroup", id: group, scale: viewport.tool === "resize", handle: field === "width" ? "e" : "s",
              delta: field === "width" ? { x: delta, y: 0 } : { x: 0, y: delta } };
          } else edit = { type: "transformSelection", ids, field, value: field === "opacity" ? next : delta };
          dispatch(previewResize(live ? { edit } : null));
          if (!live) dispatch(editScene(edit));
        }} />;
    })}
    {!link && items.every(item => item.parent) && <button type="button"
      aria-pressed={mixedVisibility ? "mixed" : visible} onClick={() => setVisible(ids, !visible)}
      className="control col-span-full flex w-full cursor-pointer items-center justify-center gap-1.5 font-medium hover:bg-tool-hover aria-pressed:text-tool-active">
      <VisibilityIcon size={15} />
      {mixedVisibility ? STRINGS.properties.hideAll : visible ? STRINGS.properties.visible : STRINGS.properties.hidden}
    </button>}
    {animating && ids.length === 1 && items[0] && <>
      <span className="col-span-2 text-control-muted">{STRINGS.animation.stretchContent}</span>
      {[STRINGS.animation.scaleX, STRINGS.animation.scaleY].map((label, i) =>
        <NumberField key={label} label={label} icon={i ? STRINGS.animation.y : STRINGS.animation.x}
          unit={STRINGS.properties.percent} min={0.01} max={10000}
          value={100 * (items[0].stretch?.[i] ?? 1)} onChange={(value, preview) => {
            const stretch: [number, number] = [...(items[0].stretch ?? [1, 1])];
            stretch[i] = value / 100;
            if (preview) dispatch(previewField({ id, path: "stretch", value: stretch }));
            else change(id, { stretch });
          }} />)}
    </>}
  </div>;
}
