import { Diamond } from "../cels/diamond";
import { transparent } from "../../api/style";
import { useMemo } from "react";
import { PenLine } from "lucide-react";
import { useAppSelector } from "../../api/store";
import { pageColors } from "../../api/page-colors";
import { mixedKeys, type Paint } from "../../api/selection-style";
import { STRINGS } from "../../assets/strings.js";
import { ColorField } from "../ui/color-field";
import { NumberField } from "../ui/number-field";

const s = STRINGS.properties;
type Props = {
  clearPreview: () => void;
  parents: Set<string | null>;
  values: Paint[];
  fills: Paint[];
  boxes: Paint[];
  update: (patch: Partial<Paint>, preview?: boolean) => void;
};

export function PaintFields({ parents, fills, boxes, values, update, clearPreview }: Props) {
  const value = values[0];
  const mixed = mixedKeys(values);
  const objects = useAppSelector(state => state.slides.objects);
  const slides = useAppSelector(state => state.slides.slides);
  const order = useAppSelector(state => state.slides.objectOrder);
  const colors = useMemo(() => {
    const palette = new Set<string>();
    for (const parent of parents) {
      if (parent && slides[parent]?.background) palette.add(slides[parent].background);
      const ids = parent === null ? order : slides[parent]?.children ?? [];
      for (const color of pageColors(objects, ids, parent)) palette.add(color);
    }
    return [...palette];
  }, [objects, slides, order, parents]);
  const keying = useAppSelector(state => state.studio.enabled && state.slides.viewport.selection.ids.length === 1);
  return <section className="grid grid-cols-[minmax(2.875rem,max-content)_minmax(0,1fr)_4.625rem] items-center gap-x-1 gap-y-2">
    {fills.length > 0 && <>
      <span className="flex items-center justify-between gap-0.5 font-semibold">{s.fill}<Diamond path="style.fill" /></span>
      <ColorField label={s.fill} mixed={mixedKeys(fills).has("fill")} value={fills[0].fill} colors={colors} onCancel={clearPreview}
        onChange={(fill, preview) => update({ fill }, preview)} />
      <span />
    </>}
    {boxes.length > 0 && <>
      <span className="flex items-center justify-between gap-0.5 font-semibold">{s.box}<Diamond path="style.background" /></span>
      <ColorField label={s.boxBackground} value={boxes[0].background ?? transparent} colors={colors}
        mixed={boxes.some(box => (box.background ?? transparent) !== (boxes[0].background ?? transparent))}
        onCancel={clearPreview} onChange={(background, preview) => update({ background }, preview)} />
      <span />
    </>}
    <span className="flex items-center justify-between gap-0.5 font-semibold">{s.stroke}<Diamond path="style.stroke" /></span>
    <ColorField label={s.stroke} mixed={mixed.has("stroke")} value={value.stroke} colors={colors} onCancel={clearPreview}
      onChange={(stroke, preview) => update({ stroke }, preview)} />
    <div className="grid grid-flow-col grid-cols-1 items-center gap-1">
      <NumberField icon={!keying && <PenLine size={13} />} onCancel={clearPreview} label={s.weight} min={0} max={100} unit={s.pixels}
        mixed={mixed.has("strokeWidth")} value={value.strokeWidth} onChange={(strokeWidth, preview) => update({ strokeWidth }, preview)} />
      <Diamond path="style.strokeWidth" />
    </div>
  </section>;
}
