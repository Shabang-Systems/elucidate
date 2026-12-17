import type { Box } from "../scene";

type Zoom = { scale: number; origin?: "center" | "bottom" };
export const zoomEffects: Readonly<Record<string, Zoom>> = {
  scale: { scale: 0 },
  zoomFade: { scale: 0 },
  zoomLarge: { scale: 4 },
  zoomSmaller: { scale: 2/3 },
  zoomLarger: { scale: 4/3 },
  zoomCenter: { scale: 0, origin: "center" },
  zoomBottom: { scale: 8, origin: "bottom" },
};

export function zoomPose(name: string, box: Box, page: Box | undefined, visible: number, exiting: boolean) {
  const { origin, scale } = zoomEffects[name];
  const cx = box.x + box.width/2, cy = box.y + box.height/2;
  let x = cx, y = cy, factor = scale;
  if (origin && page) {
    if (origin === "center" || !exiting) x = page.x + page.width/2;
    if (origin === "bottom") {
      const area = box.width * box.height / (page.width * page.height);
      factor = (7.4 - 6 * Math.min(1, Math.max(.3, area))) / .7;
      y = page.y + page.height + factor * box.height/2;
    } else y = page.y + page.height/2;
  }
  const t = 1 - visible;
  return { x: cx + (x-cx)*t, y: cy + (y-cy)*t, scale: visible + factor*t };
}
