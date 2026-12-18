interface SkPath {
  transform(matrix: number[]): SkPath;
  dash(on: number, off: number, phase: number): SkPath | null;
  stroke(options: { width: number; cap: object; join: object; miter_limit: number }): SkPath | null;
  toSVGString(): string;
  delete(): void;
}
export interface PathKit {
  FromSVGString(data: string): SkPath | null;
  StrokeJoin: { MITER: object; ROUND: object; BEVEL: object };
  StrokeCap: { BUTT: object; ROUND: object; SQUARE: object };
}
export default function init(options: { locateFile?: (name: string) => string; wasmBinary?: Uint8Array }): Promise<PathKit>;
