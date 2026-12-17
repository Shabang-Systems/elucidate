type Point = { x: number; y: number };
type Segment = { point: Point; handleIn: Point; handleOut: Point };
type Shape = {
  fillRule: "nonzero" | "evenodd";
  segments: Segment[];
  children?: Shape[];
  intersect(mask: Shape): Shape;
  resolveCrossings(): Shape;
};
declare const paper: {
  setup(size: unknown): void;
  settings: { insertItems: boolean };
  Size: new(width: number, height: number) => unknown;
  CompoundPath: new(data: string) => Shape;
};
export default paper;
