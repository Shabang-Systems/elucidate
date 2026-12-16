import { AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal,
  AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween } from "lucide-react";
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

export function AlignmentFields({ ids, framed }: { ids: string[]; framed: boolean }) {
  const dispatch = useAppDispatch();
  const single = ids.length === 1;
  return <section aria-label={s.alignment} className="grid gap-1.5">
    <div className="flex items-center justify-between">
      <h2 className="font-semibold">{s.alignment}</h2>
      <span className="text-[11px] text-control-muted">{single ? framed ? s.frame : s.noFrame : s.selection}</span>
    </div>
    <div className="flex justify-between">
      {(Object.keys(tools) as Arrangement[]).map(action => {
        const Icon = tools[action];
        const spacing = action === "spaceX" || action === "spaceY";
        return <button key={action} type="button" title={s.arrange[action]} aria-label={s.arrange[action]}
          disabled={spacing ? ids.length < 3 : single && !framed}
          className="grid size-7 cursor-pointer place-items-center rounded-md enabled:hover:bg-control enabled:active:text-tool-active disabled:cursor-default disabled:opacity-30"
          onClick={() => dispatch(editScene({ type: "arrange", ids, action }))}>
          <Icon size={15} />
        </button>;
      })}
    </div>
  </section>;
}
