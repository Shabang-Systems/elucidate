import { useMemo } from "react";
import type { Item } from "./scene";
import { arcData } from "../api/arc";

// The red and green channels encode the inward normal of a rounded tile.
// Taper the displacement to zero across the flat center.
export function Glass({ item, prefix, behind, moving }: {
  item: Item; prefix: string; behind: Item[]; moving?: boolean;
}) {
  const { id, x, y, width, height, rotation = 0, content, style } = item;
  const circle = content?.kind === "circle";
  const arc = circle && content.arc && (content.arc.ratio || Math.abs(content.arc.sweep) !== 360) ? content.arc : null;
  const r = Math.min(width / 2, height / 2, circle ? width / 2 : content?.kind === "frame" ? content.layout.radius : style?.radius ?? 0);
  const map = useMemo(() => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 128;
    const ctx = tile.getContext("2d")!;
    const pixels = ctx.createImageData(128, 128);
    const rim = Math.max(1, Math.min(48, width / 4, height / 4));
    for (let i = 0; i < 128 * 128; i++) {
      const u = ((i % 128 + .5) / 128 - .5) * width;
      const v = ((Math.floor(i / 128) + .5) / 128 - .5) * height;
      const dx = Math.abs(u) - width / 2 + r, dy = Math.abs(v) - height / 2 + r;
      const norm = Math.hypot(Math.max(0, dx), Math.max(0, dy));
      const distance = r - norm - Math.min(0, Math.max(dx, dy));
      const scale = 126 * Math.max(0, 1 - Math.max(0, distance) / rim) ** 2;
      pixels.data[i * 4] = 128 - scale * Math.sign(u) * (norm ? Math.max(0, dx) / norm : Number(dx >= dy));
      pixels.data[i * 4 + 1] = 128 - scale * Math.sign(v) * (norm ? Math.max(0, dy) / norm : Number(dy > dx));
      pixels.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    return tile.toDataURL();
  }, [width, height, r]);
  const key = prefix + "-glass-" + id;
  const box = { x, y, width, height };
  const pivot = (x + width / 2) + " " + (y + height / 2);
  const shape = arc ? <path transform={`translate(${pivot})`} d={arcData(arc, width / 2)} clipRule="evenodd" /> : <rect {...box} rx={r}/>;
  return <g pointerEvents="none" opacity={item.opacity} transform={`rotate(${rotation} ${pivot})`}>
    <defs>
      <clipPath id={key}>{shape}</clipPath>
      <linearGradient id={key+"-light"} x2=".4" y2="1">
        <stop stopColor="white" stopOpacity=".95"/><stop offset=".6" stopColor="white" stopOpacity=".1"/>
        <stop offset="1" stopColor="white" stopOpacity=".65"/>
      </linearGradient>
      <filter id={key+"-lens"} filterUnits="userSpaceOnUse" {...box} colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={style?.blur ?? 12} edgeMode="duplicate" result="frost"/>
        <feImage {...box} href={map} preserveAspectRatio="none" result="normal"/>
        <feDisplacementMap in="frost" in2="normal" scale={2 * (style?.depth ?? 18)} xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
    <g clipPath={`url(#${key})`}>
      <g filter={`url(#${key}-lens)`}>
        <g transform={`rotate(${-rotation} ${pivot})`}>
          <g style={{ transform: moving ? "translate(calc(-1 * var(--drag-x)), calc(-1 * var(--drag-y)))" : undefined }}>
            {behind.map(({ id }) => <use key={id} href={`#${prefix}-art-${id}`} />)}
          </g>
        </g>
      </g>
      <g fill="white" fillOpacity=".09" stroke={`url(#${key}-light)`} strokeWidth={4}>{shape}</g>
    </g>
  </g>;
}
