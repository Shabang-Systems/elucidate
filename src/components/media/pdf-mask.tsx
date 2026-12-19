import { useId, type ReactNode } from "react";
import { maskTransform, sourceMask } from "../../api/media/pdf-mask-layout";
import type { SoftMask } from "../../api/media/pdf-mask";
import type { Item } from "../scene";

type Props = { mask: SoftMask; children: ReactNode } & (
  { anchor: Item } | { items: Item[]; moving?: ReadonlySet<string> }
);

// Single objects rotate outside their mask. A group mask lives in page space.
export function PdfMask(props: Props) {
  const id = useId();
  const { mask, children } = props;
  let transform: DOMMatrix | undefined;
  let drag = false;
  if ("anchor" in props) {
    const original = sourceMask(props.anchor)?.original;
    if (original) transform = maskTransform(original, props.anchor);
  } else {
    // Use the most common placement so editing one child doesn't pull the
    // mask off its siblings. Ignore roundoff from normalized PDF coordinates.
    const votes = new Map<string, number>();
    let best = 0;
    for (const item of props.items) {
      const original = sourceMask(item)?.original;
      if (!original) continue;
      const matrix = maskTransform(original, item, item.rotation);
      const { a, b, c, d, e, f } = matrix;
      const key = [a, b, c, d, e, f].map(n => Math.round(n * 1e4)).join();
      const count = (votes.get(key) ?? 0) + 1;
      votes.set(key, count);
      if (count > best) {
        transform = matrix;
        best = count;
        if (best > props.items.length / 2) break;
      }
    }
    drag = !!props.moving && props.items.every(item =>
      props.moving?.has(item.id) || (item.parent && props.moving?.has(item.parent)));
  }
  if (!transform) return children;
  return <>
    <mask id={id} style={{ maskType: "alpha" }}>
      <g style={{ transform: drag ? "translate(var(--drag-x), var(--drag-y))" : undefined }}>
        {"path" in mask ? <path transform={transform.toString()} d={mask.path} fillRule={mask.evenOdd ? "evenodd" : "nonzero"} fill="white" /> :
          <image transform={transform.toString()} href={mask.url} x={mask.x} y={mask.y}
            width={mask.width} height={mask.height} preserveAspectRatio="none" />}
      </g>
    </mask>
    {/* WebKit applies the mask to each draw unless the contents composite first. */}
    <g mask={`url(#${id})`}><g style={{ isolation: "isolate" }}>{children}</g></g>
  </>;
}
