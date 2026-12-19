import { emojiPresentation } from "../api/text-format";
import { Fragment, type CSSProperties } from "react";
import { listRows, markerType, softBreak, visualLines } from "../api/list";
import { runPaint } from "../api/text-runs";
import { fontFace, layoutRuns, runFont, textPaint } from "./text-metrics";
import type { Bullet, ObjectStyle } from "../api/style";

// A zero-advance marker sits in the reserved gutter. The transparent text
// mirrors native wrapping and alignment without entering the editable value.
export function ListMarkers({ text, bullet, style, paragraphs, appearance }: { appearance: ObjectStyle; paragraphs?: number[]; text: string; bullet: Bullet; style: CSSProperties }) {
  const type = appearance.typography;
  return <div aria-hidden data-markers={bullet} className="pointer-events-none size-full overflow-hidden select-none"
    style={{ ...style, color: "transparent", WebkitTextStroke: "0" }}>
    {listRows(text, bullet, type?.bulletAlign).map(({ tabs, body, marker, anchor, start }, i) => <Fragment key={i}>
      {i > 0 && "\n"}{tabs}<span data-marker="" className="inline-block w-[1em] whitespace-nowrap"
        style={{ ...(type?.bulletFont && fontFace(markerType(type))), textAlign: anchor, ...textPaint(runPaint(appearance, body ? start : undefined, true), paragraphs?.[i]), marginLeft: `-${style.paddingLeft}`, marginRight: `calc(${style.paddingLeft} - 1em)` }}>{marker}</span>
      {type && (type.runs?.length || body.includes(softBreak) || emojiPresentation.test(body)) ? layoutRuns(body, type, start, tabs.length).map(part =>
        <span key={part.start} style={{ ...runFont(type, part), WebkitTextStrokeWidth: 0 }}>{visualLines(text.slice(part.start, part.end))}</span>
      ) : visualLines(body)}
    </Fragment>)}
  </div>;
}
