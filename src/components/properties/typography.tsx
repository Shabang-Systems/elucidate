import { localFace } from "../../api/media/font-family";
import { useInlineRange } from "./use-inline-range";
import type { ReactNode } from "react";
import { AlignCenter, AlignCenterHorizontal, AlignEndHorizontal, AlignLeft, AlignRight,
  AlignStartHorizontal, ArrowLeftRight, ArrowUpDown, Type } from "lucide-react";
import { listRows } from "../../api/list";
import { mixedKeys } from "../../api/selection-style";
import { hasFormat } from "../../api/text-format";
import { runType } from "../../api/text-runs";
import { textWeight, textTracking, type Bullet, type Typography } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { Segments } from "../ui/segments";
import { FontMenu } from "../ui/font-menu";
import { fontFace } from "../text-metrics";
import { Select } from "../ui/select";

const s = STRINGS.properties;
const faces = { ...s.faces, semibold: s.semibold, semiboldItalic: s.semiboldItalic };
type Face = keyof typeof faces;
const faceStyle = (key: Face) => {
  const face = key === "semibold" ? "regular" : key === "semiboldItalic" ? "italic" : key;
  return { face, fontWeight: face === key ? textWeight({ face }) : 600 };
};

type Props = { children: ReactNode; mixed: ReadonlySet<keyof Typography>; clearPreview: () => void; value: Typography; update: (patch: Partial<Typography>, preview?: boolean) => void };

export function TypographyFields({ children, mixed, value, update, clearPreview }: Props) {
  const { selected, apply, cancel } = useInlineRange();
  const runs = selected?.parts.map(part => runType(value, part));
  const current = runs?.[0] ?? value;
  const varying = runs ? mixedKeys(runs) : mixed;
  const alias = localFace(current.font);
  const weight = alias && current.fontWeight === undefined && textWeight(current) === 400 ? alias.weight : textWeight(current);
  const face = weight === 600 ? (hasFormat(current, "italic") ? "semiboldItalic" : "semibold")
    : weight >= 700 ? (hasFormat(current, "italic") ? "boldItalic" : "bold")
    : hasFormat(current, "italic") ? "italic" : "regular";
  const dismiss = selected ? cancel : clearPreview;
  const change = (patch: Partial<Pick<Typography, "font" | "size" | "face" | "letterSpacing" | "fontWeight" | "fontWidth">>, preview = false) => {
    if (!selected) return update(patch, preview);
    const { face, ...fields } = patch;
    if (face) {
      const type = { ...value, ...patch, face };
      const bold = hasFormat(type, "bold"), italic = hasFormat(type, "italic");
      return apply({
        fontWeight: patch.fontWeight,
        bold: bold === hasFormat(value, "bold") ? undefined : bold,
        italic: italic === hasFormat(value, "italic") ? undefined : italic,
      }, preview);
    }
    if (fields.fontWeight !== undefined) return apply({ fontWeight: fields.fontWeight, bold: undefined }, preview);
    if (fields.font === value.font) fields.font = undefined;
    if (fields.size === value.size) fields.size = undefined;
    apply(fields, preview);
  };
  return <section aria-label={s.typography} className="grid grid-cols-1 gap-2">
    <h2 className="font-semibold">{s.typography}</h2>
    <div className="min-w-0">
      <FontMenu mixed={varying.has("font")} value={alias?.family ?? current.font} onPreview={font => change({ font }, true)} onCancel={dismiss} onChange={font => change({ font })} />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="min-w-0">
        <Select label={s.face} options={Object.keys(faces) as Face[]} mixed={varying.has("face") || varying.has("fontWeight")} value={face}
          name={face => faces[face]} onPreview={face => change(faceStyle(face), true)} onCancel={dismiss}
          onChange={face => change(faceStyle(face))} render={face => <>
            <span style={fontFace({ font: alias?.family ?? current.font, ...faceStyle(face) })}>{faces[face]}</span>
            <span className="ml-auto text-base" style={fontFace({ font: alias?.family ?? current.font, ...faceStyle(face) })}>{s.cases.normal}</span>
          </>} />
      </div>
      <div className="min-w-0">
        <NumberField onCancel={dismiss} icon={<Type size={14} />} label={s.size} unit={s.pixels} min={1} max={1024}
          mixed={varying.has("size")} value={current.size} onChange={(size, preview) => change({ size }, preview)} />
      </div>
      <div className="min-w-0">
        <NumberField onCancel={clearPreview} icon={<ArrowUpDown size={14} />} label={s.lineHeight} unit={s.percent} min={50} max={500}
          mixed={mixed.has("lineHeight")} value={value.lineHeight} onChange={(lineHeight, preview) => update({ lineHeight }, preview)} />
      </div>
      <div className="min-w-0">
        <NumberField onCancel={dismiss} icon={<ArrowLeftRight size={14} />} label={s.letterSpacing} unit={s.pixels}
          min={-1024} max={1024} mixed={runs ? runs.some(run => textTracking(run) !== textTracking(current)) : mixed.has("letterSpacing")}
          value={textTracking(current)} onChange={(letterSpacing, preview) => change({ letterSpacing }, preview)} />
      </div>
      <div className="property-fields col-span-2">
        <span>{s.fontWeight}</span>
        <NumberField label={s.fontWeight} min={1} max={1000} value={weight} mixed={varying.has("fontWeight")}
          onCancel={dismiss} onChange={(fontWeight, preview) => change({ fontWeight }, preview)} />
        <span>{s.fontWidth}</span>
        <NumberField label={s.fontWidth} unit={s.percent} min={50} max={200} value={current.fontWidth ?? 100}
          mixed={varying.has("fontWidth")} onCancel={dismiss} onChange={(fontWidth, preview) => change({ fontWidth }, preview)} />
      </div>
      <div className="col-span-2 grid grid-cols-2 gap-2">
        {children}
      </div>
    </div>
    <div className="property-fields">
      <span>{s.bulletStyle}</span>
      <Select<Bullet> plainOption="none" label={s.bulletStyle} mixed={mixed.has("bullet")} value={value.bullet ?? "none"}
        options={Object.keys(s.bullets) as Bullet[]} name={bullet => s.bullets[bullet]}
        onPreview={bullet => update({ bullet }, true)} onCancel={clearPreview}
        onChange={bullet => update({ bullet })} render={bullet => bullet === "none" ? s.bullets.none : <>
          <span aria-hidden className="mr-1 grid w-14 grid-cols-[1rem_1fr] items-center gap-x-1 text-right text-[10px] leading-[11px]">
            {listRows("\n", bullet).map(({ marker }, index) => <span className="contents" key={index}>
              <span>{marker}</span><span className="h-px bg-control-muted" />
            </span>)}
          </span>
          {s.bullets[bullet]}
        </>} />
      {!mixed.has("bullet") && value.bullet && value.bullet !== "none" && <>
        <span>{s.bulletFont}</span>
        <FontMenu marker value={value.bulletFont ?? ""} mixed={mixed.has("bulletFont")} onCancel={clearPreview}
          onPreview={bulletFont => update({ bulletFont }, true)} onChange={bulletFont => update({ bulletFont })} />
        <span>{s.bulletAlign}</span>
        <Segments label={s.bulletAlign} value={value.bulletAlign ?? "auto"} mixed={mixed.has("bulletAlign")}
          onChange={bulletAlign => update({ bulletAlign })} options={{
            auto: [s.autoAlign, s.autoAlign], start: [s.left, <AlignLeft size={14} />], end: [s.right, <AlignRight size={14} />],
          }} />
        <span>{s.bulletGap}</span>
        <NumberField label={s.bulletGap} unit={s.pixels} min={0} max={1024} onCancel={clearPreview}
          mixed={mixed.has("bulletGap")} value={value.bulletGap ?? value.size / 2}
          onChange={(bulletGap, preview) => update({ bulletGap }, preview)} />
      </>}
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="min-w-0">
        <Segments label={s.horizontal} mixed={mixed.has("align")} value={value.align} onChange={align => update({ align })} options={{
          left: [s.left, <AlignLeft size={15} />], center: [s.center, <AlignCenter size={15} />], right: [s.right, <AlignRight size={15} />],
        }} />
      </div>
      <div className="min-w-0">
        <Segments label={s.vertical} mixed={mixed.has("vertical")} value={value.vertical} onChange={vertical => update({ vertical })} options={{
          top: [s.top, <AlignStartHorizontal size={15} />], middle: [s.middle, <AlignCenterHorizontal size={15} />],
          bottom: [s.bottom, <AlignEndHorizontal size={15} />],
        }} />
      </div>
    </div>
  </section>;
}
