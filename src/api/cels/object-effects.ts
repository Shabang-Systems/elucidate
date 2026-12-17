import type { Box } from "../scene";

type Preset = { id: number; subtype: number };
export const objectEffects: Readonly<Record<string, Preset>> = {
  crawlTop: { id:7, subtype:1 }, crawlRight: { id:7, subtype:2 },
  crawlBottom: { id:7, subtype:4 }, crawlLeft: { id:7, subtype:8 },
  peekTop: { id:12, subtype:1 }, peekRight: { id:12, subtype:2 },
  peekBottom: { id:12, subtype:4 }, peekLeft: { id:12, subtype:8 },
  spiral: { id:15, subtype:0 },
  stretchTop: { id:17, subtype:1 }, stretchRight: { id:17, subtype:2 },
  stretchBottom: { id:17, subtype:4 }, stretchLeft: { id:17, subtype:8 },
  stretchHorizontal: { id:17, subtype:10 }, stretchVertical: { id:17, subtype:5 },
  swivelHorizontal: { id:19, subtype:10 }, swivelVertical: { id:19, subtype:5 },
};

export function objectPose({ id, subtype }: Preset, box: Box, page: Box, visible: number, exiting: boolean) {
  const horizontal = !!(subtype & 10);
  const sign = subtype === 1 || subtype === 8 ? -1 : subtype === 2 || subtype === 4 ? 1 : 0;
  const cx = box.x + box.width/2, cy = box.y + box.height/2;
  const away = 1-visible;
  let x = cx, y = cy, sx = 1, sy = 1;
  if (id === 15) {
    // The spiral is circular in normalized slide space, around the object's
    // resting center. Its other endpoint is the lower left of the page.
    const theta = (exiting ? 1 : -1)*2*Math.PI*away;
    const u = (page.x-cx)/page.width, v = (page.y+page.height-cy)/page.height;
    x += away*page.width*(u*Math.cos(theta)-v*Math.sin(theta));
    y += away*page.height*(u*Math.sin(theta)+v*Math.cos(theta));
    sx = sy = visible;
  } else if (id === 7) {
    if (horizontal) x += away*((sign < 0 ? page.x-box.width : page.x+page.width)-box.x);
    else y += away*((sign < 0 ? page.y-box.height : page.y+page.height)-box.y);
  } else if (id === 19) {
    const size = Math.sin(2.5*Math.PI*visible);
    if (horizontal) sx = size;
    else sy = size;
  } else {
    const delta = sign*away*(id === 12 ? 1.125 : .5);
    if (horizontal) x += delta*box.width;
    else y += delta*box.height;
    if (id === 17) {
      if (horizontal) sx = visible;
      else sy = visible;
    }
  }
  return { x, y, sx, sy };
}
