import { Fragment, type CSSProperties } from "react";
import { listRows } from "../api/list";
import { textParts } from "../api/text-runs";
import { runFont, textPaint } from "./text-metrics";
import type { Bullet, ObjectStyle } from "../api/style";

// A zero-advance marker sits in the reserved gutter. The transparent text
// mirrors native wrapping and alignment without entering the editable value.
export function ListMarkers({ text, bullet, style, paragraphs, appearance }: { appearance: ObjectStyle; paragraphs?: number[]; text: string; bullet: Bullet; style: CSSProperties }) {
  const type = appearance.typography;
  return <div aria-hidden data-markers={bullet} className="pointer-events-none size-full overflow-hidden select-none"
    style={{ ...style, color: "transparent", WebkitTextStroke: "0" }}>
    {listRows(text, bullet).map(({ tabs, body, marker, anchor, start }, i) => <Fragment key={i}>
      {i > 0 && "\n"}{tabs}<span data-marker="" className="inline-block w-[1em] whitespace-nowrap"
        style={{ textAlign: anchor, ...textPaint(appearance, paragraphs?.[i]), marginLeft: `-${style.paddingLeft}`, marginRight: `calc(${style.paddingLeft} - 1em)` }}>{marker}</span>
      {type?.runs?.length ? textParts(type.runs, start, start + body.length).map(part =>
        <span key={part.start} style={runFont(type, part)}>{text.slice(part.start, part.end)}</span>
      ) : body}
    </Fragment>)}
  </div>;
}
