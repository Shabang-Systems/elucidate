import { PdfMask } from "./media/pdf-mask";
import { sourceMask } from "../api/media/pdf-mask-layout";
import { useId } from "react";
import { GradientPaint } from "./gradient";
import { fontStack, resolvedFont } from "../api/media/document-fonts";
import { imageColorMatrix } from "../api/media/image-color";
import { ImageObject } from "./media/image";
import { SvgObject } from "./media/svg";
import { HtmlObject } from "./media/html";
import { MathObject } from "./media/math";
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
  ghost?: boolean;
};

export function SceneObject(props: SceneObjectProps) {
  const { item, ghost } = props;
  const paint = useId().replace(/:/g, "");
  const style = useAppSelector(state => ghost ? item.style :
    state.slides.viewport.stylePreview?.[item.id] ?? item.style ?? state.slides.objects[item.id]?.style);
  // Scale the original layout as a unit, including text, strokes and gradients.
  const [sx, sy] = item.stretch?.map(n => Math.max(1e-9, n)) ?? [1,1];
  const scaled = sx !== 1 || sy !== 1;
  const source = scaled ? { ...item, width: item.width/sx, height: item.height/sy } : item;
  const gradient = style?.gradient;
  const field = item.content?.kind === "text" ? "background" : "fill";
  let body = style && gradient && gradient.kind !== "none" ? <>
    <GradientPaint box={source} id={paint} gradient={gradient} start={style[field] ?? transparent}/>
    <Artwork {...props} item={source} style={{ ...style, [field]: `url(#${paint})` }}/>
  </> : <Artwork {...props} item={source} style={style}/>;
  const layer = sourceMask(item);
  if (layer) for (const mask of layer.masks)
    body = <PdfMask mask={mask} anchor={source}>{body}</PdfMask>;
  return scaled ? <g transform={`translate(${item.x} ${item.y}) scale(${sx} ${sy}) translate(${-item.x} ${-item.y})`}>
    {body}
  </g> : body;
}

function Artwork({ item, interactive, zoom, ghost, style }: SceneObjectProps & { style: Item["style"] }) {
  const { id } = item;
  const clip = useId().replace(/:/g, "");
  const tint = style?.effect === "glass" ? .16 : undefined;
  const draftShear = useAppSelector(state => !ghost ? state.slides.viewport.shearPreview?.[id] : undefined);
  const draftTile = useAppSelector(state => !ghost ? state.slides.viewport.tilePreview?.[id] : undefined);
  const draftCrop = useAppSelector(state => !ghost ? state.slides.viewport.cropPreview?.[id] : undefined);
  const draftArc = useAppSelector(state => !ghost ? state.slides.viewport.arcPreview?.[id] : undefined);
  const preview = useAppSelector(state => {
    const resize = state.slides.viewport.resize;
    return !ghost && resize?.id === id ? resize : null;
  });
  const content = preview?.content ?? item.content;
  const { x, y, width, height } = preview?.box ?? item;
  const events = interactive ? "all" : "none";
  if (content?.kind === "image" || content?.kind === "html" || content?.kind === "svg" || content?.kind === "math") {
    const oval = content.kind === "image" ? Math.min(1, Math.max(0, (style?.oval ?? 0) / 100)) : 0;
    const matrix = content.kind === "image" && imageColorMatrix(style);
    const radius = style?.radius ?? 0;
    const corners = oval ? {
      rx: (1 - oval) * Math.min(radius, width / 2) + oval * width / 2,
      ry: (1 - oval) * Math.min(radius, height / 2) + oval * height / 2,
    } : { rx: style?.radius };
    const clipped = !!(radius || oval);
    return <g transform={`translate(${x} ${y})`}>
      {content.kind !== "math" && <rect {...corners} width={width} height={height} fill={style?.fill ?? transparent} pointerEvents="none" />}
      {clipped && <clipPath id={clip}><rect width={width} height={height} {...corners} /></clipPath>}
      {matrix && <filter id={clip+"-color"} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={matrix.join(" ")} />
      </filter>}
      <g pointerEvents="none" clipPath={clipped ? `url(#${clip})` : undefined}
        filter={matrix ? `url(#${clip}-color)` : undefined}>
        {content.kind === "image" ? <ImageObject {...content} shear={draftShear ?? content.shear} tile={draftTile ?? content.tile} crop={draftCrop ?? content.crop} width={width} height={height} />
          : content.kind === "svg" ? <SvgObject source={content.source} width={width} height={height} />
          : content.kind === "html" ? <HtmlObject source={content.source} width={width} height={height} />
          : <MathObject artwork={content.artwork} source={content.source} fill={style?.fill ?? defaultText.fill} width={width} height={height} />}
      </g>
      <rect {...corners} data-object={id} width={width} height={height} fill="none" stroke={style?.stroke}
        strokeWidth={style?.strokeWidth} className="cursor-move" pointerEvents={events} />
    </g>;
  }
  if (content?.kind === "frame") {
    const paint = style ?? defaultFrame;
    return <rect data-object={id} x={x} y={y} width={width} height={height} rx={content.layout.radius} fillOpacity={tint}
      pointerEvents={events} className="cursor-move" fill={paint.fill}
      stroke={paint.stroke} strokeWidth={paint.strokeWidth} />;
  }
  if (content?.kind === "path") {
    return <VectorPath ghost={ghost} id={id} box={{ x, y, width, height }} content={content} style={style ?? defaultPath}
        zoom={zoom} interactive={interactive} />;
  }
  if (content?.kind === "circle") {
    const arc = draftArc ?? content.arc;
    if (arc && (arc.ratio || Math.abs(arc.sweep) !== 360)) {
      return <path fillOpacity={tint} data-object={id} transform={`translate(${x + width / 2} ${y + height / 2})`}
        d={arcData(arc, width / 2)} pointerEvents={interactive ? "visiblePainted" : "none"} fillRule="evenodd"
        className="cursor-move fill-circle" style={{ fill: style?.fill, stroke: style?.stroke, strokeWidth: style?.strokeWidth }} />;
    }
    return <circle fillOpacity={tint} data-object={id} cx={x + width / 2} cy={y + height / 2} r={width / 2}
      pointerEvents={events} className="cursor-move fill-circle"
      style={{ fill: style?.fill, stroke: style?.stroke, strokeWidth: style?.strokeWidth }} />;
  }
  if (content?.kind === "text") {
    const [mx, my] = style?.typography?.mirror ?? [false, false];
    const sx = mx !== !!preview?.flip?.[0] ? -1 : 1;
    const sy = my !== !!preview?.flip?.[1] ? -1 : 1;
    const transpose = style?.typography?.transpose;
    const box = { x: 0, y: 0, width: transpose ? height : width, height: transpose ? width : height };
    const matrix = transpose ? `0 ${sy} ${sx} 0` : `${sx} 0 0 ${sy}`;
    return <g transform={`matrix(${matrix} ${sx < 0 ? x + width : x} ${sy < 0 ? y + height : y})`}>
      <rect {...box} rx={style?.radius} fill={style?.background ?? transparent} pointerEvents="none" />
      {zoom ? <TextBox ghost={ghost} pdf={item.pdf} pdfPage={item.pdfPage} pdfIndex={item.pdfIndex} reveal={item.reveal}
          paragraphs={item.paragraphs} appearance={style ?? defaultText} id={id} text={content.text} box={box} interactive={interactive} />
        : <text x={0} y={0} dominantBaseline="hanging" fontSize={style?.typography?.size ?? defaultText.typography?.size}
            fontFamily={fontStack(resolvedFont(item, style?.typography?.font ?? defaultText.typography!.font))} fill={style?.fill ?? defaultText.fill}>{content.text}</text>}
    </g>;
  }
  return <rect strokeLinejoin={style?.strokeJoin} strokeMiterlimit={style?.miterLimit ?? 10}
    rx={style?.radius} fillOpacity={tint} x={x} y={y} width={width} height={height} data-object={id} pointerEvents={events}
    className="cursor-move" style={{ fill: style?.fill ?? defaultCircle.fill, stroke: style?.stroke, strokeWidth: style?.strokeWidth }} />;
}
