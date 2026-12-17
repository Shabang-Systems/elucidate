export type Bullet = "number" | "none" | "disc" | "ring" | "square" | "dash" | "diamond";
export type Cap = "flat" | "round" | "square" | "arrow" | "triangle" | "dot" | "diamond";

export type TextRun = {
  start: number;
  end: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
};

export type Typography = {
  runs?: TextRun[];
  bullet?: Bullet;
  bulletGap?: number;
  transpose?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  mirror?: [boolean, boolean];
  font: string;
  face: "regular" | "italic" | "bold" | "boldItalic";
  size: number;
  lineHeight: number;
  align: "left" | "center" | "right";
  vertical: "top" | "middle" | "bottom";
  casing: "normal" | "small-caps" | "uppercase" | "lowercase";
};

export const transparent = "#00000000";

export type Gradient = { kind: "none" | "vertical" | "horizontal" | "diagonal" | "radial"; color: string };
export type ObjectStyle = {
  gradient?: Gradient;
  startCap?: Cap;
  endCap?: Cap;
  background?: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  typography: Typography | null;
};

export const defaultType: Typography = {
  font: "Arial", face: "regular", underline: false, strikethrough: false, size: 48, lineHeight: 125,
  align: "left", vertical: "middle", casing: "normal",
};

export const defaultText: ObjectStyle = {
  fill: "#0D1821", stroke: "#0D1821", strokeWidth: 0, typography: defaultType,
};
export const defaultCircle: ObjectStyle = { ...defaultText, fill: "#3E7CB1", typography: null };
export const defaultFrame: ObjectStyle = { ...defaultCircle, fill: "#FFFFFF" };
export const defaultPath: ObjectStyle = { ...defaultCircle, fill: "#A0EEC0", strokeWidth: 5 };
