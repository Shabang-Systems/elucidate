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
  const slide = slides[id];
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
  </div>;
}
