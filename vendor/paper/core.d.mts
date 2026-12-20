type Point = { x: number; y: number };
type Segment = { point: Point; handleIn: Point; handleOut: Point };
type Shape = {
  bounds: Point & { width: number; height: number };
  fillRule: "nonzero" | "evenodd";
  segments: Segment[];
  children?: Shape[];
  isEmpty(): boolean;
  contains(point: Point): boolean;
  getIntersections(other: Shape): unknown[];
  subtract(mask: Shape): Shape;
  unite(mask: Shape): Shape;
  intersect(mask: Shape): Shape;
  resolveCrossings(): Shape;
};
type Path = {
  length: number;
  pathData: string;
  simplify(tolerance: number): boolean;
  splitAt(offset: number): Path | null;
};
declare const paper: {
  setup(size: unknown): void;
  settings: { insertItems: boolean };
  Size: new(width: number, height: number) => unknown;
  Path: new(data: string) => Path;
  CompoundPath: new(data: string) => Shape;
};
export default paper;
