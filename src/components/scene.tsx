import { arcData } from "../api/arc";
import { memo, useId, type CSSProperties } from "react";
import { useAppSelector } from "../api/store";
import { VectorPath } from "./vector-path";
import { transparent, defaultCircle, defaultFrame, defaultPath, defaultText } from "../api/style";
import TextBox from "./text-box";
import type { Box, Content } from "../api/scene";
import SlideLabel from "./slide-label";

export type Item = Box & { id: string; kind: "slide" | "object"; content?: Content; parent?: string | null; frame?: string; background?: string | null; name?: string | null };
type SceneProps = {
  items: Item[];
  zoom?: number;
  interactive?: boolean;
  copying?: boolean;
  movingIds?: ReadonlySet<string>;
};

export type Translation = CSSProperties & { "--drag-x": string; "--drag-y": string };

function SceneObject({ item, interactive, zoom, movingIds }: Omit<SceneProps, "items"> & { item: Item }) {
  const { id, parent } = item;
  const draftArc = useAppSelector(state => state.slides.viewport.arcPreview?.[id]);
  const preview = useAppSelector(state => {
    const resize = state.slides.viewport.resize;
    return resize?.id === id ? resize : null;
  });
  const style = useAppSelector(state => {
    const draft = state.slides.viewport.stylePreview;
    return draft?.[id] ?? state.slides.objects[id]?.style;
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
      <VectorPath id={id} box={{ x, y, width, height }} content={content} style={style ?? defaultPath}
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
      {zoom ? <TextBox appearance={style ?? defaultText} id={id} text={content.text} box={box} interactive={interactive} />
        : <text x={0} y={0} dominantBaseline="hanging" fontSize={style?.typography?.size ?? defaultText.typography?.size}
            fontFamily={style?.typography?.font ?? defaultText.typography?.font} fill={style?.fill ?? defaultText.fill}>{content.text}</text>}
    </g></g>;
  }
  return <rect x={x} y={y} width={width} height={height} data-object={id} pointerEvents={events}
    className="cursor-move" style={{ transform, fill: style?.fill ?? defaultCircle.fill, stroke: style?.stroke, strokeWidth: style?.strokeWidth }} />;
}

export default memo(function Scene({ items, copying, movingIds, ...props }: SceneProps) {
  if (!copying || !movingIds) return <SceneLayer items={items} movingIds={movingIds} {...props} />;
  const copies = items.filter(item => movingIds.has(item.id) || (item.parent != null && movingIds.has(item.parent)));
  return <>
    <SceneLayer items={items} zoom={props.zoom} />
    <SceneLayer items={copies} zoom={props.zoom} movingIds={movingIds} />
  </>;
});

function SceneLayer({ items, zoom, interactive, movingIds }: SceneProps) {
  const prefix = useId().replace(/:/g, "");
  const preview = useAppSelector(state => state.slides.viewport.stylePreview);
  const frames = items.filter(item => item.content?.kind === "frame");
  const byFrame = new Map(frames.map(frame => [frame.id, frame.content]));
  const ancestors = new Map<string, string[]>();
  const clipped = (id: string, node: React.JSX.Element) => {
    for (const frame of ancestors.get(id) ?? []) {
      if (movingIds?.has(id) && !movingIds.has(frame)) continue;
      node = <g key={id} clipPath={`url(#${prefix}-${frame})`}>{node}</g>;
    }
    return node;
  };
  const layer = items.map(item => {
    const { id, kind, x, y, width, height, name } = item;
    if (kind === "object") {
      if (item.frame) {
        const clips = ancestors.get(item.frame) ?? [];
        const parent = byFrame.get(item.frame);
        ancestors.set(id, parent?.kind === "frame" && parent.layout.clip ? [...clips, item.frame] : clips);
      }
      return clipped(id, <SceneObject key={id} item={item} zoom={zoom} interactive={interactive} movingIds={movingIds} />);
    }
    const box = { x, y, width, height };
    const moving = movingIds?.has(id);
    const transform = moving ? "translate(var(--drag-x), var(--drag-y))" : undefined;
    return (
      <g key={id} style={{ transform }}>
        {zoom && <SlideLabel id={id} name={name} box={box} zoom={zoom} interactive={interactive} />}
        <rect {...box} data-surface={id} style={{ fill: preview?.[id]?.fill ?? item.background ?? undefined }} pointerEvents={interactive ? "all" : "none"}
          className={zoom ? "fill-slide drop-shadow-[0_1px_3px_var(--color-slide-shadow)]" : "fill-slide"} />
        {zoom && (
          <rect {...box} data-slide={id} fill="none" stroke="transparent" strokeWidth={5}
            vectorEffect="non-scaling-stroke" pointerEvents={interactive ? "stroke" : "none"} className="peer cursor-grab active:cursor-grabbing" />
        )}
        <rect {...box} vectorEffect="non-scaling-stroke" pointerEvents="none" fill="none"
          className={moving ? "stroke-slide-focus" : "stroke-slide-edge transition-colors duration-100 peer-hover:stroke-slide-focus"} />
      </g>
    );
  });
  return <>
    <defs>{frames.map(({ id, x, y, width, height, content }) => content?.kind === "frame" && content.layout.clip &&
      <clipPath key={id} id={`${prefix}-${id}`}>
        <rect x={x} y={y} width={width} height={height} rx={content.layout.radius}
          style={{ transform: movingIds?.has(id) ? "translate(var(--drag-x), var(--drag-y))" : undefined }} />
      </clipPath>)}</defs>
    {layer}
    {zoom && frames.map(({ id, x, y, width, height, content }) => content?.kind === "frame" &&
      clipped(id, <g key={id} style={{ transform: movingIds?.has(id) ? "translate(var(--drag-x), var(--drag-y))" : undefined }}>
        <rect x={x} y={y} width={width} height={height} rx={content.layout.radius}
          data-object={id} fill="none" stroke="transparent" strokeWidth={7} vectorEffect="non-scaling-stroke"
          pointerEvents={interactive ? "stroke" : "none"} className="cursor-move" />
      </g>))}
  </>;
}
