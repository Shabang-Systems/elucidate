import type { ReactNode } from "react";
import { shadowGeometry } from "../api/shadow";
import { effectInk, type ObjectStyle } from "../api/style";
import type { Item } from "./scene";

type Props = { item: Item; style: ObjectStyle; artId: string; moving?: boolean; children: ReactNode };

// Tint the source alpha before applying the page-space blur. The reference
// shares the original artwork, including its current animation and opacity.
export function Shadow({ item, style, artId, moving, children }: Props) {
  const blur = style.blur ?? 12;
  const shadow = style.effect === "shadow" ? shadowGeometry(style, item) : undefined;
  const ink = artId + "-ink";
  // The referenced artwork already includes the live drag. Undo it inside
  // the projection so the pointer delta is never scaled or skewed.
  return <g pointerEvents="none" aria-hidden="true"
    style={{ transform: moving ? "translate(var(--drag-x), var(--drag-y))" : undefined }}>
    <defs>
      <filter id={ink} colorInterpolationFilters="sRGB">
        <feFlood floodColor={effectInk(style)} />
        <feComposite in2="SourceAlpha" operator="in" />
      </filter>
      {!!blur && <filter id={ink+"-blur"} x="-100%" y="-100%" width="300%" height="300%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={blur} />
      </filter>}
    </defs>
    <g filter={blur ? `url(#${ink}-blur)` : undefined}>
      <g transform={shadow?.transform}>
        {/* SVG use omits foreignObject, so text and HTML supply a noninteractive copy. */}
        <g filter={`url(#${ink})`}>
          {children ?? <use href={"#"+artId}
            style={{ transform: moving ? "translate(calc(-1 * var(--drag-x)), calc(-1 * var(--drag-y)))" : undefined }} />}
        </g>
      </g>
    </g>
  </g>;
}
