// Office can cache a text run in the author's font even when playback
// substitutes another family. Only separate ink across a clear row or column.
type MathLabel = { text: string; font: string; fill: string; position: "above" | "before" | "after"; bold: boolean; baseline: number };

export type MathPreview = {
  size: number;
  align: "left" | "center" | "right";
  label?: MathLabel;
  formula?: string;
  headingBaseline?: number;
};

export function labelBoundary({data, width, height}: Pick<ImageData, "width" | "height" | "data">, baseline?: number, trailing = false) {
  // For a separate paragraph require a clear gap just below the label.
  // Reject wraps or disconnected accents rather than erase part of a formula.
  if (baseline !== undefined) {
    const rows = new Uint8Array(height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[4*(y*width+x)+3]) { rows[y] = 1; break; }
      }
    }
    const first = rows.indexOf(1);
    if (first < 0) return;
    const end = rows.indexOf(0, first);
    if (end < 0) return;
    const split = rows.indexOf(1, end);
    if (Math.abs(end-baseline) <= baseline*.2 && split-end >= baseline*.1 && split > baseline) {
      return {first,split};
    }
    return;
  }
  const spans = inkColumns({data,width,height});
  const open = spans[0];
  if (!open) return;
  if (!trailing) {
    const tall = spans.find(span => span.top < height*.2 || span.bottom-1 >= height*.8);
    if (tall && tall !== open) return { first:open.left, split:tall.left };
    return;
  }
  // A suffix can be as tall as the formula. Require a unique matching
  // closing delimiter before removing any of the original ink.
  if (open.bottom-open.top < height*.35) return;
  const matches = spans.slice(2, -1).filter(span =>
    Math.abs(span.top-open.top) <= 1 && Math.abs(span.bottom-open.bottom) <= 1 &&
    Math.abs((span.right-span.left)-(open.right-open.left)) <= 1);
  if (matches.length !== 1) return;
  const close = matches[0];
  return { first:open.left, split:close.right, middle:(close.top+close.bottom)/2,
    labelStart:spans[spans.indexOf(close)+1].left, end:spans[spans.length-1].right };
}

export function inkColumns({data, width, height}: Pick<ImageData, "width" | "height" | "data">, separateRows = false) {
  // Labels need a fully transparent column for cropping. When counting
  // glyphs, adjacent columns can also be separated by a vertical gap.
  let lastTop = height, lastBottom = 0;
  const spans: { left: number; right: number; top: number; bottom: number }[] = [];
  for (let x = 0; x < width; x++) {
    let top = height, bottom = 0;
    for (let y = 0; y < height; y++) {
      if (!data[4*(y*width+x)+3]) continue;
      top = Math.min(top, y);
      bottom = y+1;
    }
    if (!bottom) continue;
    const previous = spans[spans.length-1];
    const gap = separateRows && (lastBottom < top || bottom < lastTop);
    lastTop = top;
    lastBottom = bottom;
    if (previous?.right === x && !gap) {
      previous.right++;
      previous.top = Math.min(previous.top, top);
      previous.bottom = Math.max(previous.bottom, bottom);
    } else spans.push({ left:x, right:x+1, top, bottom });
  }
  return spans;
}
