export type Bullet = "number" | "none" | "disc" | "ring" | "square" | "dash" | "diamond";
export type Cap = "flat" | "round" | "square" | "arrow" | "triangle" | "dot" | "diamond" | "stealth";
export type CapSize = { width: "sm" | "med" | "lg"; length: "sm" | "med" | "lg" };

export type TextRun = {
  start: number;
  end: number;
  font?: string;
  casing?: Typography["casing"];
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  size?: number;
  letterSpacing?: number;
  fontWeight?: number;
  fontWidth?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  kerning?: boolean;
};

export type Typography = {
  runs?: TextRun[];
  bullet?: Bullet;
  bulletGap?: number;
  bulletAlign?: "auto" | "start" | "end";
  bulletFont?: string;
  transpose?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  kerning?: boolean;
  mirror?: [boolean, boolean];
  font: string;
  face: "regular" | "italic" | "bold" | "boldItalic";
  size: number;
  lineHeight: number;
  letterSpacing?: number;
  fontWeight?: number;
  fontWidth?: number;
  align: "left" | "center" | "right";
  vertical: "top" | "middle" | "bottom";
  casing: "normal" | "small-caps" | "uppercase" | "lowercase";
};

export function textWeight(type: Pick<Typography, "face" | "fontWeight">) {
  return type.fontWeight ?? (type.face === "bold" || type.face === "boldItalic" ? 700 : 400);
}

export function textTracking(type: Pick<Typography, "font" | "size" | "letterSpacing">) {
  return type.letterSpacing ?? (type.font === "Arial" ? type.size / 80 : 0);
}

export const transparent = "#00000000";

export type Gradient = {
  kind: "none" | "vertical" | "horizontal" | "diagonal" | "linear" | "radial";
  color: string;
  angle?: number;
  scaled?: boolean;
  ellipse?: [number, number, number, number];
  focus?: [number, number];
  stops?: { offset: number; color: string }[];
};
export const blends = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"] as const;
export const effects = ["none", "glass", "blur", "shadow", "glow", "repeat"] as const;
// PDF line join codes use this order.
export const strokeJoins = ["miter", "round", "bevel"] as const;
export function defaultJoin(kind?: string) {
  return kind === "rectangle" ? "miter" : "round";
}

export type ObjectStyle = {
  blend?: typeof blends[number];
  effect?: typeof effects[number];
  repeatCount?: number;
  repeatX?: number;
  repeatY?: number;
  radius?: number;
  oval?: number;
  grayscale?: number;
  brightness?: number;
  contrast?: number;
  blur?: number;
  effectColor?: string;
  shadowX?: number;
  shadowY?: number;
  shadowScaleX?: number;
  shadowScaleY?: number;
  shadowSkewX?: number;
  shadowSkewY?: number;
  shadowOriginX?: number;
  shadowOriginY?: number;
  shadowRotate?: boolean;
  depth?: number;
  gradient?: Gradient;
  startCap?: Cap;
  endCap?: Cap;
  startCapSize?: CapSize;
  endCapSize?: CapSize;
  background?: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeJoin?: typeof strokeJoins[number];
  miterLimit?: number;
  typography: Typography | null;
};

export function effectInk(style: ObjectStyle) {
  return style.effectColor ?? (style.effect === "glow" ? style.fill : "#0D182140");
}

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
