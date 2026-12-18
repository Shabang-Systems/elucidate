import { CaretsToAxisDashedHorizontal, CaretsToAxisDashedVertical, RotateCcwSquare, RotateCwSquare,
  ArrowDown, ArrowUp, SendToBack, BringToFront, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal,
  AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween } from "lucide-react";
import type { Transform } from "../../api/transform";
import type { StackAction } from "../../api/stack";
import type { Arrangement } from "../../api/arrange";
import { editScene } from "../../api/slides";
import { useAppDispatch } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";

const s = STRINGS.properties;
const tools = {
  left: AlignStartVertical, centerX: AlignCenterVertical, right: AlignEndVertical,
  top: AlignStartHorizontal, centerY: AlignCenterHorizontal, bottom: AlignEndHorizontal,
  spaceX: AlignHorizontalSpaceBetween, spaceY: AlignVerticalSpaceBetween,
};

const transforms = {
  flipY: CaretsToAxisDashedHorizontal, flipX: CaretsToAxisDashedVertical,
  left: RotateCcwSquare, right: RotateCwSquare,
};
const stacking = { backward: ArrowDown, forward: ArrowUp, back: SendToBack, front: BringToFront };
const button = "grid size-7 cursor-pointer place-items-center rounded-md enabled:hover:bg-control enabled:active:text-tool-active disabled:cursor-default disabled:opacity-30";

export function AlignmentFields({ ids, framed, flex }: { ids: string[]; framed: boolean; flex: boolean }) {
  const dispatch = useAppDispatch();
  const single = ids.length === 1;
  const title = flex ? s.transformTitle : s.alignment;
  return <section aria-label={title} className="grid gap-1.5">
    <div className="flex items-center justify-between">
      <h2 className="font-semibold">{title}</h2>
      {!flex && <span className="text-[11px] text-control-muted">{single ? framed ? s.frame : s.noFrame : s.selection}</span>}
    </div>
    {!flex && <div className="flex justify-between">
      {(Object.keys(tools) as Arrangement[]).map(action => {
        const Icon = tools[action];
        const spacing = action === "spaceX" || action === "spaceY";
        return <button key={action} type="button" title={s.arrange[action]} aria-label={s.arrange[action]}
          disabled={spacing ? ids.length < 3 : single && !framed}
          className={button}
          onClick={() => dispatch(editScene({ type: "arrange", ids, action }))}>
          <Icon size={15} />
        </button>;
      })}
    </div>}
    <div className="flex justify-between">
      {(Object.keys(transforms) as Transform[]).map(action => {
        const Icon = transforms[action];
        return <button key={action} type="button" className={button} title={s.transform[action]} aria-label={s.transform[action]}
          onClick={() => dispatch(editScene({ type: "transform", ids, action }))}><Icon size={15} /></button>;
      })}
      {(Object.keys(stacking) as StackAction[]).map(action => {
        const Icon = stacking[action];
        return <button key={action} type="button" className={button} title={s.transform[action]} aria-label={s.transform[action]}
          onClick={() => dispatch(editScene({ type: "stack", ids, action }))}><Icon size={15} /></button>;
      })}
    </div>
  </section>;
}
