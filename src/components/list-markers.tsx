import { Fragment, type CSSProperties } from "react";
import { listRows } from "../api/list";
import { textPaint } from "./text-metrics";
import type { Bullet, ObjectStyle } from "../api/style";

// A zero-advance marker sits in the reserved gutter. The transparent text
// mirrors native wrapping and alignment without entering the editable value.
export function ListMarkers({ text, bullet, style, paragraphs, appearance }: { appearance: ObjectStyle; paragraphs?: number[]; text: string; bullet: Bullet; style: CSSProperties }) {
  return <div aria-hidden data-markers={bullet} className="pointer-events-none size-full overflow-hidden select-none"
    style={{ ...style, color: "transparent", WebkitTextStroke: "0" }}>
    {listRows(text, bullet).map(({ tabs, body, marker, anchor }, i) => <Fragment key={i}>
      {i > 0 && "\n"}{tabs}<span className="inline-block w-[1em] whitespace-nowrap"
        style={{ textAlign: anchor, ...textPaint(appearance, paragraphs?.[i]), marginLeft: `-${style.paddingLeft}`, marginRight: `calc(${style.paddingLeft} - 1em)` }}>{marker}</span>{body}
    </Fragment>)}
  </div>;
}
