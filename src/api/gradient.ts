import type { Gradient } from "./style";

export function gradientAngle(gradient: Gradient) {
  if (gradient.kind === "vertical") return 90;
  if (gradient.kind === "diagonal") return 45;
  return gradient.kind === "linear" ? gradient.angle ?? 0 : 0;
}

export function gradientStops(start: string, gradient: Gradient) {
  return [{ offset: 0, color: start }, ...gradient.stops ?? [], { offset: 1, color: gradient.color }];
}

// Project all four corners onto the gradient axis. Scaled angles use the
// unit square, while unscaled angles keep their direction in canvas space.
export function gradientAxis(gradient: Gradient, width: number, height: number) {
  const radians = gradientAngle(gradient) * Math.PI / 180;
  const w = gradient.scaled === false ? width : 1;
  const h = gradient.scaled === false ? height : 1;
  const x = Math.cos(radians) * w, y = Math.sin(radians) * h;
  const span = (Math.abs(x) + Math.abs(y)) / (x*x + y*y || 1);
  return { x1: (1-x*span)/2, y1: (1-y*span)/2, x2: (1+x*span)/2, y2: (1+y*span)/2 };
}

// Split the widest interval at its current color, including alpha.
export function insertGradientStop(start: string, gradient: Gradient) {
  const points = gradientStops(start, gradient);
  let gap = 0;
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i+1].offset - points[i].offset > points[gap+1].offset - points[gap].offset) gap = i;
  }
  const a = points[gap], b = points[gap+1];
  const channels = [1, 3, 5, 7].map(i => {
    const left = parseInt(a.color.slice(i, i+2) || "ff", 16);
    const right = parseInt(b.color.slice(i, i+2) || "ff", 16);
    return Math.round((left+right)/2).toString(16).padStart(2, "0");
  });
  if (channels[3] === "ff") channels.pop();
  points.splice(gap+1, 0, { offset: (a.offset+b.offset)/2, color: "#" + channels.join("").toUpperCase() });
  return points.slice(1, -1);
}

// Source reuse must survive field reordering and numeric round trips.
export function sameGradient(a?: Gradient, b?: Gradient) {
  if (!a || !b) return (a?.kind ?? "none") === (b?.kind ?? "none");
  const near = (x: number, y: number) => Math.abs(x - y) < 1e-10;
  return a.kind === b.kind && a.color === b.color && a.scaled === b.scaled &&
    (a.focus ?? [0,0]).every((v, i) => near(v, b.focus?.[i] ?? 0)) &&
    near(gradientAngle(a), gradientAngle(b)) &&
    (a.ellipse ?? [.5,.5,.5,.5]).every((v, i) => near(v, b.ellipse?.[i] ?? .5)) &&
    (a.stops?.length ?? 0) === (b.stops?.length ?? 0) &&
    (a.stops ?? []).every(({ color, offset }, i) =>
      color === b.stops?.[i].color && near(offset, b.stops[i].offset));
}
