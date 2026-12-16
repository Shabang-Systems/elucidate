import { Fragment, type CSSProperties } from "react";
import { listRows } from "../api/list";
import type { Bullet } from "../api/style";

// A zero-advance marker sits in the reserved gutter. The transparent text
// mirrors native wrapping and alignment without entering the editable value.
export function ListMarkers({ text, bullet, style, paragraphs }: { paragraphs?: number[]; text: string; bullet: Bullet; style: CSSProperties }) {
  return <div aria-hidden data-markers={bullet} className="pointer-events-none size-full overflow-hidden select-none"
    style={{ ...style, color: "transparent", WebkitTextStroke: "0" }}>
    {listRows(text, bullet).map(({ tabs, body, marker }, i) => <Fragment key={i}>
      {i > 0 && "\n"}{tabs}<span className="inline-block w-[1em] text-right whitespace-nowrap"
        style={{ opacity: paragraphs?.[i], marginLeft: `-${style.paddingLeft}`, marginRight: `calc(${style.paddingLeft} - 1em)`, color: style.color, WebkitTextStroke: style.WebkitTextStroke }}>{marker}</span>{body}
    </Fragment>)}
  </div>;
}
