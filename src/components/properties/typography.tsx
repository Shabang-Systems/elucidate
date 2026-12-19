import { useInlineRange } from "./use-inline-range";
import type { ReactNode } from "react";
import { AlignCenter, AlignCenterHorizontal, AlignEndHorizontal, AlignLeft, AlignRight,
  AlignStartHorizontal, ArrowLeftRight, ArrowUpDown, Type } from "lucide-react";
import { listRows } from "../../api/list";
import { textTracking, type Bullet, type Typography } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { Segments } from "../ui/segments";
import { FontMenu } from "../ui/font-menu";
import { fontFace } from "../text-metrics";
import { Select } from "../ui/select";

const s = STRINGS.properties;

type Props = { children: ReactNode; mixed: ReadonlySet<keyof Typography>; clearPreview: () => void; value: Typography; update: (patch: Partial<Typography>, preview?: boolean) => void };

export function TypographyFields({ children, mixed, value, update, clearPreview }: Props) {
  const { selected, apply, cancel } = useInlineRange();
  const spacing = selected?.parts.map(part => part.letterSpacing ?? textTracking(value));
  return <section aria-label={s.typography} className="grid grid-cols-1 gap-2">
    <h2 className="font-semibold">{s.typography}</h2>
    <div className="min-w-0">
      <FontMenu mixed={mixed.has("font")} value={value.font} onPreview={font => update({ font }, true)} onCancel={clearPreview} onChange={font => update({ font })} />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="min-w-0">
        <Select label={s.face} options={Object.keys(s.faces) as Typography["face"][]} mixed={mixed.has("face")} value={value.face}
          name={face => s.faces[face]} onPreview={face => update({ face }, true)} onCancel={clearPreview}
          onChange={face => update({ face })} render={face => <>
            <span style={fontFace({ font: value.font, face })}>{s.faces[face]}</span>
            <span className="ml-auto text-base" style={fontFace({ font: value.font, face })}>{s.cases.normal}</span>
          </>} />
      </div>
      <div className="min-w-0">
        <NumberField onCancel={clearPreview} icon={<Type size={14} />} label={s.size} unit={s.pixels} min={1} max={1024}
          mixed={mixed.has("size")} value={value.size} onChange={(size, preview) => update({ size }, preview)} />
      </div>
      <div className="min-w-0">
        <NumberField onCancel={clearPreview} icon={<ArrowUpDown size={14} />} label={s.lineHeight} unit={s.percent} min={50} max={500}
          mixed={mixed.has("lineHeight")} value={value.lineHeight} onChange={(lineHeight, preview) => update({ lineHeight }, preview)} />
      </div>
      <div className="min-w-0">
        <NumberField onCancel={selected ? cancel : clearPreview} icon={<ArrowLeftRight size={14} />} label={s.letterSpacing} unit={s.pixels}
          min={-1024} max={1024} mixed={spacing ? spacing.some(n => n !== spacing[0]) : mixed.has("letterSpacing")}
          value={spacing?.[0] ?? textTracking(value)}
          onChange={(letterSpacing, preview) => selected ? apply({ letterSpacing }, preview) : update({ letterSpacing }, preview)} />
      </div>
      <div className="col-span-2 grid grid-cols-2 gap-2">
        {children}
      </div>
    </div>
    <div className="grid grid-cols-[auto_1fr] items-center gap-2">
      <span className="flex items-center justify-between gap-1 font-medium">{s.bulletStyle}</span>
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
        <span className="font-medium">{s.bulletFont}</span>
        <FontMenu marker value={value.bulletFont ?? ""} mixed={mixed.has("bulletFont")} onCancel={clearPreview}
          onPreview={bulletFont => update({ bulletFont }, true)} onChange={bulletFont => update({ bulletFont })} />
        <span className="font-medium">{s.bulletAlign}</span>
        <Segments label={s.bulletAlign} value={value.bulletAlign ?? "auto"} mixed={mixed.has("bulletAlign")}
          onChange={bulletAlign => update({ bulletAlign })} options={{
            auto: [s.autoAlign, s.autoAlign], start: [s.left, <AlignLeft size={14} />], end: [s.right, <AlignRight size={14} />],
          }} />
        <span className="flex items-center justify-between gap-1 font-medium">{s.bulletGap}</span>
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
