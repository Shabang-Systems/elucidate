import { markerType } from "../../api/list";
import { useMemo } from "react";
import { arcData, fullCircle } from "../../api/arc";
import { pathData } from "../../api/path";
import { displayText } from "../../api/references";
import { useAppSelector } from "../../api/store";
import { defaultType } from "../../api/style";
import { runType } from "../../api/text-runs";
import { textRuns } from "../animation/text-runs";
import type { Item } from "../scene";
import { textLayout } from "../text-metrics";

function HiddenText({ item }: { item: Item }) {
  const text = useAppSelector(state => item.content?.kind === "text" ? displayText(item.content.text, state.slides) : "");
  const type = item.style?.typography ?? defaultType;
  const { width, height, show } = item;
  const [mx, my] = type.mirror ?? [false, false];
  const sx = mx ? -1 : 1, sy = my ? -1 : 1;
  const matrix = type.transpose ? `0 ${sy} ${sx} 0` : `${sx} 0 0 ${sy}`;
  const lines = useMemo(() => textRuns({
    ...item, x: 0, y: 0, width: type.transpose ? height : width, height: type.transpose ? width : height,
  }, text, "textbox"), [item, text]);
  return <g transform={`matrix(${matrix} ${-sx * width / 2} ${-sy * height / 2})`}>
    {lines.flatMap(line => [...line.markers, ...line.runs]).map((run, i) => {
      if (show !== false && run.opacity !== 0) return null;
      const face = run.marker ? markerType(type) : runType(type, type.runs?.find(r => r.start === run.offset) ?? {});
      return <text key={i} x={run.x} y={run.y + run.height / 2} dominantBaseline="central"
        textAnchor={run.marker ?? "start"} style={{ ...textLayout(face), textDecorationLine: "none" }}>{run.text}</text>;
    })}
  </g>;
}

export function HiddenOutline({ item, zoom }: { item: Item; zoom: number }) {
  const { content, width, height, rotation = 0 } = item;
  const text = content?.kind === "text";
  if (item.show !== false && !(text && item.paragraphs?.includes(0))) return null;
  return <g data-hidden-outline={item.id} pointerEvents="none" aria-hidden="true"
    transform={`translate(${-width / 2} ${height / 2}) rotate(${rotation})`}
    fill="none" className="stroke-tool-active" strokeOpacity={text ? 0.3 : 0.38} strokeWidth={(text ? 0.8 : 1) / zoom}
    strokeLinecap="round" strokeDasharray={text ? undefined : `${0.1 / zoom} ${4 / zoom}`}>
    {text ? <HiddenText item={item} />
      : content?.kind === "circle" ? <path d={arcData(content.arc ?? fullCircle, width / 2)} />
      : content?.kind === "path" ? <path transform={`translate(${-width / 2} ${-height / 2})`}
          d={pathData(content.nodes, content.closed, width, height)} />
      : <rect x={-width / 2} y={-height / 2} width={width} height={height}
          rx={content?.kind === "frame" ? content.layout.radius : undefined} />}
  </g>;
}
