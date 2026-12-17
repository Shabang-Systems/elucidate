import type { Box } from "../scene";

// Each name describes the endpoint away from the resting pose. Office
// reverses its direction codes on exit, including the two slight zooms.
type Zoom = { enter: number; exit: number; scale: number; expression: string; origin?: "center" | "bottom" };
export const zoomEffects: Readonly<Record<string, Zoom>> = {
  scale: { enter: 16, exit: 32, scale: 0, expression: "0" },
  zoomFade: { enter: 16, exit: 32, scale: 0, expression: "0" },
  zoomLarge: { enter: 32, exit: 16, scale: 4, expression: "4" },
  zoomSmaller: { enter: 272, exit: 288, scale: 2/3, expression: "2/3" },
  zoomLarger: { enter: 288, exit: 272, scale: 4/3, expression: "4/3" },
  zoomCenter: { enter: 528, exit: 544, scale: 0, expression: "0", origin: "center" },
  zoomBottom: { enter: 36, exit: 20, scale: 8, expression: "(6*min(max(ppt_w*ppt_h,.3),1)-7.4)/-.7", origin: "bottom" },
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
