import { GradientField } from "./gradient";
import { transparent } from "../../api/style";
import { formatSelection, type PaintRange, type TextPaint } from "../inline-editor";
import { useEffect, useMemo, useRef, useState } from "react";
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
  const editing = useAppSelector(state => state.slides.viewport.selection.editing);
  const [range, setRange] = useState<PaintRange>();
  const previewing = useRef(false);
  useEffect(() => {
    if (!editing) return;
    const sync = (event: Event) => setRange((event as CustomEvent<PaintRange>).detail);
    document.addEventListener("elucidate:text-paint", sync);
    return () => {
      document.removeEventListener("elucidate:text-paint", sync);
      setRange(undefined);
      previewing.current = false;
    };
  }, [editing]);
  const selected = range?.id === editing && range?.parts.length ? range : undefined;
  const inks = selected ? selected.parts.map(part => ({ ...values[0], ...part })) : values;
  const value = inks[0];
  const mixed = mixedKeys(inks);
  const changeInk = (paint: TextPaint, preview = false) => {
    if (!selected) return update(paint, preview);
    previewing.current = preview;
    if (paint.stroke && !mixed.has("strokeWidth") && !value.strokeWidth) paint = { ...paint, strokeWidth: 1 };
    formatSelection(selected.id, { range: selected, paint, preview });
  };
  const cancelInk = () => {
    if (previewing.current && selected) formatSelection(selected.id, { range: selected, paint: {}, preview: true });
    previewing.current = false;
    clearPreview();
  };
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
  return <section className="grid grid-cols-[minmax(2.875rem,max-content)_minmax(0,1fr)_4.625rem] items-center gap-x-1 gap-y-2">
    {fills.length > 0 && <>
      <span className="flex items-center justify-between gap-0.5 font-semibold">{s.fill}</span>
      <ColorField label={s.fill} mixed={mixedKeys(selected ? inks : fills).has("fill")} value={selected ? value.fill : fills[0].fill} colors={colors} onCancel={cancelInk}
        onChange={(fill, preview) => changeInk({ fill }, preview)} />
      <span />
    </>}
    {boxes.length > 0 && <>
      <span className="flex items-center justify-between gap-0.5 font-semibold">{s.box}</span>
      <ColorField label={s.boxBackground} value={boxes[0].background ?? transparent} colors={colors}
        mixed={boxes.some(box => (box.background ?? transparent) !== (boxes[0].background ?? transparent))}
        onCancel={clearPreview} onChange={(background, preview) => update({ background }, preview)} />
      <span />
    </>}
    {fills.length > 0 && <GradientField start={fills[0].fill} value={fills[0].gradient} colors={colors} cancel={clearPreview}
      change={(gradient, live) => update({ gradient }, live)} />}
    <span className="flex items-center justify-between gap-0.5 font-semibold">{s.stroke}</span>
    <ColorField label={s.stroke} mixed={mixed.has("stroke")} value={value.stroke} colors={colors} onCancel={cancelInk}
      onChange={(stroke, preview) => changeInk({ stroke }, preview)} />
    <div className="grid grid-flow-col grid-cols-1 items-center gap-1">
      <NumberField icon={<PenLine size={13} />} onCancel={cancelInk} label={s.weight} min={0} max={100} unit={s.pixels}
        mixed={mixed.has("strokeWidth")} value={value.strokeWidth} onChange={(strokeWidth, preview) => changeInk({ strokeWidth }, preview)} />
    </div>
  </section>;
}
