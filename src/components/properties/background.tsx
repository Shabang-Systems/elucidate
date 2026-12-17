import { createNextState } from "@reduxjs/toolkit";
import { routeMarkers } from "../../api/slide-route";
import { animate as saveAnimation, selectAnimation } from "../../api/cels/studio";
import { NumberField } from "../ui/number-field";
import { pageField } from "../../api/page-number";
import { GradientField } from "./gradient";
import { pageColors } from "../../api/page-colors";
import { editScene, previewStyle } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { defaultFrame } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { Property } from "../cels/property";
import { ColorField } from "../ui/color-field";

export function BackgroundField({ id }: { id: string }) {
  const dispatch = useAppDispatch();
  const { objects, slides, viewport } = useAppSelector(state => state.slides);
  const animate = useAppSelector(state => state.studio.enabled);
  const data = useAppSelector(selectAnimation);
  const end = useAppSelector(state => routeMarkers(state.slides.order, data).ends.includes(id));
  const delay = data.endDelays?.[id];
  const setDelay = (seconds?: number) => dispatch(saveAnimation(createNextState(data, next => {
    if (seconds === undefined) delete next.endDelays?.[id];
    else (next.endDelays ??= {})[id] = seconds;
  })));
  const slide = slides[id];
  const numbers = slide.children.filter(key => {
    const content = objects[key]?.content;
    return content?.kind === "text" && content.text.trim() === pageField;
  });
  const color = slide.background ?? defaultFrame.fill;
  const colors = [...new Set([color, ...pageColors(objects, slide.children, id)])];
  const label = STRINGS.layout.background;
  return <div className="grid grid-cols-[1fr_7rem] items-center gap-2">
    <span className="text-control-muted">{label}</span>
    <ColorField label={label} value={viewport.stylePreview?.[id]?.fill ?? color}
      colors={colors}
      onCancel={() => dispatch(previewStyle(null))}
      onChange={(fill, live) => {
        dispatch(previewStyle(live ? { [id]: { ...defaultFrame, fill } } : null));
        if (!live) dispatch(editScene({ type: "setBackground", id, color: fill }));
      }} />
    <GradientField start={color} value={viewport.stylePreview?.[id]?.gradient ?? slide.gradient} colors={colors}
      cancel={() => dispatch(previewStyle(null))} change={(gradient, live) => {
        dispatch(previewStyle(live ? { [id]: { ...defaultFrame, fill: color, gradient } } : null));
        if (!live) dispatch(editScene({ type: "setGradient", id, gradient }));
      }} />
    <span className="text-control-muted">{STRINGS.animation.opacity}</span>
    <Property id={id} path="opacity" commit={animate ? undefined : value =>
      dispatch(editScene({ type: "setPlacement", id, field: "opacity", value }))} />
    {!animate && (end || delay !== undefined) && <>
      <label className="flex cursor-pointer items-center gap-2 text-control-muted">
        <input type="checkbox" className="accent-tool-active" checked={delay !== undefined}
          onChange={e => setDelay(e.target.checked ? 1 : undefined)} />
        {STRINGS.animation.endAfter}
      </label>
      {delay !== undefined && <NumberField label={STRINGS.animation.endAfter} min={0} max={86400}
        unit={STRINGS.animation.seconds} value={delay} onChange={(n, live) => { if (!live) setDelay(n); }} />}
    </>}
    {!animate && <label className="col-span-2 flex cursor-pointer items-center justify-between text-control-muted">
      {STRINGS.layout.pageNumber}
      <input type="checkbox" className="accent-tool-active" checked={!!numbers.length} onChange={() => {
        if (numbers.length) return dispatch(editScene({ type: "deleteItems", ids: numbers }));
        const width = 120, height = 72;
        const origin = { x: slide.x + slide.width - width - 36, y: slide.y + slide.height - height - 24 };
        dispatch(editScene({ type: "addObject", id: crypto.randomUUID(), absolute: true, origin, width, height,
          content: { kind: "text", text: pageField } }));
      }}/>
    </label>}
  </div>;
}
