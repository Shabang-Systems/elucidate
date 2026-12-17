import type { Box } from "../scene";

type Preset = { kind: "crawl" | "peek" | "spiral" | "stretch" | "swivel"; direction: "top" | "right" | "bottom" | "left" | "center" | "horizontal" | "vertical" };
export const objectEffects: Readonly<Record<string, Preset>> = {
  crawlTop: { kind: "crawl", direction: "top" }, crawlRight: { kind: "crawl", direction: "right" },
  crawlBottom: { kind: "crawl", direction: "bottom" }, crawlLeft: { kind: "crawl", direction: "left" },
  peekTop: { kind: "peek", direction: "top" }, peekRight: { kind: "peek", direction: "right" },
  peekBottom: { kind: "peek", direction: "bottom" }, peekLeft: { kind: "peek", direction: "left" },
  spiral: { kind: "spiral", direction: "center" },
  stretchTop: { kind: "stretch", direction: "top" }, stretchRight: { kind: "stretch", direction: "right" },
  stretchBottom: { kind: "stretch", direction: "bottom" }, stretchLeft: { kind: "stretch", direction: "left" },
  stretchHorizontal: { kind: "stretch", direction: "horizontal" }, stretchVertical: { kind: "stretch", direction: "vertical" },
  swivelHorizontal: { kind: "swivel", direction: "horizontal" }, swivelVertical: { kind: "swivel", direction: "vertical" },
};

export function objectPose({ kind, direction }: Preset, box: Box, page: Box, visible: number, exiting: boolean) {
  const horizontal = direction === "horizontal" || direction === "left" || direction === "right";
  const sign = direction === "top" || direction === "left" ? -1 : direction === "right" || direction === "bottom" ? 1 : 0;
  const cx = box.x + box.width/2, cy = box.y + box.height/2;
  const away = 1-visible;
  let x = cx, y = cy, sx = 1, sy = 1;
  if (kind === "spiral") {
    // The spiral is circular in normalized slide space, around the object's
    // resting center. Its other endpoint is the lower left of the page.
    const theta = (exiting ? 1 : -1)*2*Math.PI*away;
    const u = (page.x-cx)/page.width, v = (page.y+page.height-cy)/page.height;
    x += away*page.width*(u*Math.cos(theta)-v*Math.sin(theta));
    y += away*page.height*(u*Math.sin(theta)+v*Math.cos(theta));
    sx = sy = visible;
  } else if (kind === "crawl") {
    if (horizontal) x += away*((sign < 0 ? page.x-box.width : page.x+page.width)-box.x);
    else y += away*((sign < 0 ? page.y-box.height : page.y+page.height)-box.y);
  } else if (kind === "swivel") {
    const size = Math.sin(2.5*Math.PI*visible);
    if (horizontal) sx = size;
    else sy = size;
  } else {
    const delta = sign*away*(kind === "peek" ? 1.125 : .5);
    if (horizontal) x += delta*box.width;
    else y += delta*box.height;
    if (kind === "stretch") {
      if (horizontal) sx = visible;
      else sy = visible;
    }
  }
  return { x, y, sx, sy };
}
