import { useMemo } from "react";
import { parseSvg } from "../../api/media/svg";

export function SvgObject({ source, width, height }: { source: string; width: number; height: number }) {
  const svg = useMemo(() => parseSvg(source), [source]);
  return svg && <image href={svg.href} width={width} height={height} />;
}
