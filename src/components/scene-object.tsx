import { arcData } from "../api/arc";
import { VectorPath } from "./vector-path";
import { transparent, defaultCircle, defaultFrame, defaultPath, defaultText } from "../api/style";
import TextBox from "./text-box";
import { useAppSelector } from "../api/store";
import type { Item } from "./scene";

export type SceneObjectProps = {
  item: Item;
  zoom?: number;
  interactive?: boolean;
  movingIds?: ReadonlySet<string>;
  ghost?: boolean;
};

export function SceneObject({ item, interactive, zoom, movingIds, ghost }: SceneObjectProps) {
  const { id, parent } = item;
  const draftArc = useAppSelector(state => !ghost ? state.slides.viewport.arcPreview?.[id] : undefined);
  const preview = useAppSelector(state => {
    const resize = state.slides.viewport.resize;
    return !ghost && resize?.id === id ? resize : null;
  });
  const style = useAppSelector(state => {
    const draft = state.slides.viewport.stylePreview;
    return ghost ? item.style : draft?.[id] ?? item.style ?? state.slides.objects[id]?.style;
  });
  const content = preview?.content ?? item.content;
  const { x, y, width, height } = preview?.box ?? item;
  const moving = movingIds?.has(id) || (parent != null && movingIds?.has(parent));
  const transform = moving ? "translate(var(--drag-x), var(--drag-y))" : undefined;
  const events = interactive ? "all" : "none";
  if (content?.kind === "frame") {
    const paint = style ?? defaultFrame;
    return <rect data-object={id} x={x} y={y} width={width} height={height} rx={content.layout.radius}
      pointerEvents={events} className="cursor-move" style={{ transform }} fill={paint.fill}
      stroke={paint.stroke} strokeWidth={paint.strokeWidth} />;
  }
  if (content?.kind === "path") {
    return <g style={{ transform }}>
      <VectorPath ghost={ghost} id={id} box={{ x, y, width, height }} content={content} style={style ?? defaultPath}
        zoom={zoom} interactive={interactive} />
    </g>;
  }
  if (content?.kind === "circle") {
    const arc = draftArc ?? content.arc;
    if (arc && (arc.ratio || Math.abs(arc.sweep) !== 360)) {
      return <g style={{ transform }}><path data-object={id} transform={`translate(${x + width / 2} ${y + height / 2})`}
        d={arcData(arc, width / 2)} pointerEvents={interactive ? "visiblePainted" : "none"} fillRule="evenodd"
        className="cursor-move fill-circle" style={{ fill: style?.fill, stroke: style?.stroke, strokeWidth: style?.strokeWidth }} /></g>;
    }
    return <circle data-object={id} cx={x + width / 2} cy={y + height / 2} r={width / 2}
      pointerEvents={events} className="cursor-move fill-circle"
      style={{ transform, fill: style?.fill, stroke: style?.stroke, strokeWidth: style?.strokeWidth }} />;
  }
  if (content?.kind === "text") {
    const [mx, my] = style?.typography?.mirror ?? [false, false];
    const sx = mx !== !!preview?.flip?.[0] ? -1 : 1;
    const sy = my !== !!preview?.flip?.[1] ? -1 : 1;
    const transpose = style?.typography?.transpose;
    const box = { x: 0, y: 0, width: transpose ? height : width, height: transpose ? width : height };
    const matrix = transpose ? `0 ${sy} ${sx} 0` : `${sx} 0 0 ${sy}`;
    return <g style={{ transform }}><g transform={`matrix(${matrix} ${sx < 0 ? x + width : x} ${sy < 0 ? y + height : y})`}>
      <rect {...box} fill={style?.background ?? transparent} pointerEvents="none" />
      {zoom ? <TextBox ghost={ghost} paragraphs={item.paragraphs} appearance={style ?? defaultText} id={id} text={content.text} box={box} interactive={interactive} />
        : <text x={0} y={0} dominantBaseline="hanging" fontSize={style?.typography?.size ?? defaultText.typography?.size}
            fontFamily={style?.typography?.font ?? defaultText.typography?.font} fill={style?.fill ?? defaultText.fill}>{content.text}</text>}
    </g></g>;
  }
  return <rect x={x} y={y} width={width} height={height} data-object={id} pointerEvents={events}
    className="cursor-move" style={{ transform, fill: style?.fill ?? defaultCircle.fill, stroke: style?.stroke, strokeWidth: style?.strokeWidth }} />;
}
