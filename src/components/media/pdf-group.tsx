import { cloneElement, useId, type CSSProperties, type ReactElement } from "react";
import type { Isolation } from "../../api/media/pdf-mask-layout";
import { transparent } from "../../api/style";
import { groupBounds } from "../../api/pivot";
import { PdfMask } from "./pdf-mask";
import { ScenePose } from "../animation/scene-pose";
import type { Item } from "../scene";

type Props = {
  group: Isolation;
  items: Item[];
  children: (ReactElement | null)[];
  moving?: ReadonlySet<string>;
  zoom?: number;
  mask?: string;
};

export function PdfGroup({ group, items, children, moving, zoom, mask }: Props) {
  const prefix = useId();
  const style: CSSProperties = { isolation: group.knockout === "backdrop" ? "auto" : "isolate",
    mixBlendMode: group.blend };

  // Later shapes remove earlier ink, even when the new paint is transparent.
  // A nested group occupies its first slot, followed by empty slots.
  const output = group.knockout ? children.slice() : children;
  const defs = [];
  if (group.knockout) {
    const bounds = groupBounds(items)!;
    const pad = items.reduce((p, item) => Math.max(p, item.style?.strokeWidth ?? 0), 1);
    const box = { x: bounds.x-pad, y: bounds.y-pad, width: bounds.width+2*pad, height: bounds.height+2*pad };
    let end = items.length;
    let later: string | undefined;
    for (let i = end - 1; i >= 0; i--) {
      const child = children[i];
      if (!child) continue;
      if (later) output[i] = cloneElement(child as ReactElement<{ mask?: string }>, { mask: `url(#${later})` });
      if (!i) break;
      const id = prefix + "-" + i;
      defs.push(<mask id={id} key={id} maskUnits="userSpaceOnUse" {...box}>
        <rect {...box} fill="white"/>
        <g id={id+"-shape"}>
          {later && <use href={"#"+later+"-shape"}/>}
          {items.slice(i, end).map(item => {
            const drag = moving?.has(item.id) || (item.parent && moving?.has(item.parent));
            const image = item.content?.kind === "image";
            const content = image ? { kind: "rectangle" as const } : item.content;
            const outline = item.style?.fill === transparent && !item.style?.gradient && !image;
            const silhouette = { typography: null, ...item.style, gradient: undefined, stroke: "#000000",
              strokeWidth: item.style?.strokeWidth ?? 0, fill: outline ? transparent : "#000000" };
            return <g key={item.id} style={{ transform: drag ? "translate(var(--drag-x), var(--drag-y))" : undefined }}>
              <ScenePose item={{ ...item, content, opacity: 1, style: silhouette }} zoom={zoom} ghost/>
            </g>;
          })}
        </g>
      </mask>);
      later = id;
      end = i;
    }
  }
  const body = group.mask
    ? <PdfMask mask={group.mask} items={items} moving={moving}>{output}</PdfMask>
    : output;
  return <g mask={mask} opacity={group.opacity} style={style}>{!!defs.length && <defs>{defs}</defs>}{body}</g>;
}
