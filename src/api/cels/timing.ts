import type { Transition } from "../animation";

export function eased(t: Transition | undefined, progress: number) {
  if (progress >= 1) return 1;
  if (!t || t.ease === "cut" || progress <= 0) return 0;
  if (t.ease === "linear") return progress;
  if (t.ease === "spring") return 1 - Math.exp(-7 * progress) * Math.cos(11 * progress);
  const [x1, y1, x2, y2] = t.ease === "bezier" && t.curve ? t.curve :
    t.ease === "ease-in" ? [0.42, 0, 1, 1] : t.ease === "ease-out" ? [0, 0, 0.58, 1] : [0.42, 0, 0.58, 1];
  const cubic = (a: number, b: number, u: number) =>
    3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (cubic(x1, x2, mid) < progress) lo = mid;
    else hi = mid;
  }
  return cubic(y1, y2, (lo + hi) / 2);
}
