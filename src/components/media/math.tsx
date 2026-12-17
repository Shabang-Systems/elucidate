import { mathGlyphs, type Glyph } from "../../api/media/math";

type Props = { source: string; width: number; height: number; fill: string };

export function MathGlyph({ path, text, matrix, color }: Glyph) {
  return text ? (
    <text transform={matrix.toString()} fontFamily="Arial, sans-serif" fontSize={884} fill={color}>
      {text}
    </text>
  ) : (
    <path transform={matrix.toString()} d={path} fill={color} />
  );
}

export function MathObject({ source, width, height, fill }: Props) {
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
