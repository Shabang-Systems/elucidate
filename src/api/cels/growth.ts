import type { Pose } from "../animation";
import { groupBounds, type Member } from "../pivot";
import type { Box } from "../scene";

export type Growth = [number, number];
export type Scalable = Member & Pick<Pose, "stretch">;

// Keep the box editable while the artwork retains its original layout.
// A group scales around one pivot, including the spaces between members.
export function scaledBox(item: Scalable, pivot: Box, [sx, sy]: Growth, progress = 1) {
  if (progress !== 1) {
    sx = 1 + (sx - 1) * progress;
    sy = 1 + (sy - 1) * progress;
  }
  const cx = pivot.x + pivot.width/2, cy = pivot.y + pivot.height/2;
  const [x, y] = item.stretch ?? [1,1];
  const stretch: Growth = [x*sx,y*sy];
  return {
    x: cx + (item.x-cx)*sx, y: cy + (item.y-cy)*sy,
    width: item.width*sx, height: item.height*sy, stretch,
  };
}

export function scalePivot(items: Scalable[]) {
  return items.length === 1 ? items[0] : groupBounds(items)!;
}
