import type { MathArtwork } from "../../api/scene";
import { artworkStamp } from "../../api/media/math-artwork";
import { ImageObject } from "./image";
import { mathGlyphs, type Glyph } from "../../api/media/math";

type Props = { artwork?: MathArtwork; source: string; width: number; height: number; fill: string };

export function MathGlyph({ path, text, matrix, color, clip }: Glyph) {
  if (clip) {
    const { x, y, width, height } = clip;
    return <g transform={matrix.toString()}>
      <svg {...clip} viewBox={`${x} ${y} ${width} ${height}`} overflow="hidden">
        <path d={path} fill={color} />
      </svg>
    </g>;
  }
  return text ? (
    <text transform={matrix.toString()} fontFamily="Arial, sans-serif" fontSize={884} fill={color}>
      {text}
    </text>
  ) : (
    <path transform={matrix.toString()} d={path} fill={color} />
  );
}

export function MathObject({ artwork, source, width, height, fill }: Props) {
  if (artwork && artwork.stamp === artworkStamp(source, fill)) {
    return <g transform={`translate(${artwork.x * width} ${artwork.y * height})`} pointerEvents="none" aria-label={source}>
      <ImageObject src={artwork.src} width={width * artwork.width} height={height * artwork.height}
        fallback={<g transform={`translate(${-artwork.x * width} ${-artwork.y * height})`}>
          <MathObject source={source} width={width} height={height} fill={fill}/>
        </g>} />
    </g>;
  }
  const glyphs = mathGlyphs(source, { x: 0, y: 0, width, height }, fill);
  return (
    <g pointerEvents="none" aria-label={source}>
      {glyphs.length ? (
        glyphs.map((g, i) => <MathGlyph {...g} key={i} />)
      ) : (
        <text className="font-presentation" fill={fill} fontSize={Math.min(36, height)} y={height * 0.8}>
          {source}
        </text>
      )}
    </g>
  );
}
