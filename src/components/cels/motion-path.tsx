import { useState } from "react";
import { BendStroke } from "../bend-stroke";
import { pathData, type Knot } from "../../api/path";
import { motionPath, saveMotion } from "../../api/cels/motion";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { PathAnchors } from "../path-anchors";
import type { Item } from "../scene";
import { SelectableEdge } from "./edge";
import { AppearanceFields } from "./appearance-fields";
import { LinkTiming } from "./link-timing";
import { useCel } from "./use-cel";

export function MotionPath({ item, previous, zoom }: { item: Item; previous: Item; zoom: number }) {
  const { transition, change, modify } = useCel();
  const tool = useAppSelector(state => state.studio.tool);
  const slide = useAppSelector(state => item.parent ? state.slides.slides[item.parent] : undefined);
  const [draft, setDraft] = useState<Knot[]>();
  const start = { x: previous.x + previous.width/2, y: previous.y + previous.height/2 };
  const end = { x: item.x + item.width/2, y: item.y + item.height/2 };
  const patch = transition?.changes[item.id];
  // The displayed pose has already returned. Draw the path to its turning point.
  if (patch?.timing?.autoReverse) {
    if (typeof patch.x === "number") end.x = (slide?.x ?? 0) + patch.x + item.width/2;
    if (typeof patch.y === "number") end.y = (slide?.y ?? 0) + patch.y + item.height/2;
  }
  const { nodes, times } = motionPath(start, end, patch?.motion);
  const path = pathData(draft ?? nodes, false);
  const update = (next: Knot[], drop: boolean) => {
    if (drop) change(item.id, { motion: saveMotion(next, times, start), unlinked: false });
    setDraft(drop ? undefined : next);
  };
  const controls = <g data-cel-control="" onClick={e => e.stopPropagation()}>
    <PathAnchors motion id={item.id} zoom={zoom} nodes={nodes} visible={draft ?? nodes}
      cancel={() => setDraft(undefined)} change={(i, node, drop) => {
        const next: Knot[] = nodes.slice();
        next[i] = node;
        update(next, drop);
      }} />
  </g>;
  if (tool === "bend") return <g data-cel-control="" data-motion={item.id}>
    <path d={path} fill="none" vectorEffect="non-scaling-stroke" className="stroke-tool-active" />
    <BendStroke path={path} nodes={nodes} closed={false} zoom={zoom} cancel={() => setDraft(undefined)}
      update={(next, drop, split) => {
        if (split && drop) {
          const { first, t } = split;
          times.splice(first + 1, 0, times[first] + t * (times[first+1] - times[first]));
        }
        update(next, drop);
      }} />
    {controls}
  </g>;
  return <SelectableEdge orientMarker path={path} start={start} end={end} zoom={zoom} controls={controls}
    label={STRINGS.animation.motion} fields={<><LinkTiming id={item.id} before={previous} after={item} /><AppearanceFields id={item.id} /></>}
    remove={() => modify((_, step) => {
      const patch = step.changes[item.id] ??= {};
      patch.unlinked = true;
      delete patch.motion;
      delete patch.timing;
      delete patch.rotationTiming;
      delete patch.emphasisTiming;
    })}>
    <path data-motion={item.id} pointerEvents="none" stroke="currentColor" fill="none"
      d="M-4 -4 L1 0 L-4 4" strokeWidth={1.5} strokeLinejoin="round" />
  </SelectableEdge>;
}
