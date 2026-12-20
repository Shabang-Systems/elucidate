import { emptyAnimation, entrance } from "../../api/animation";
import { solveWidgets } from "../../api/cels/solve";
import type { Point } from "../../api/scene";
export const hub = { x: 320, y: 180 };

export function constrainArm({ x, y }: Point, distance: number): Point {
  const data = structuredClone(emptyAnimation);
  entrance(data, "slide").changes = {
    hub: { ...hub, widget: "handle", locks: { x: true, y: true } },
    free: { x, y, widget: "handle", locks: {} },
    span: { widget: "measure", a: "hub", b: "free", distance, locks: { distance: true } },
  };
  const free = solveWidgets(data, "slide", 0, {}).get("free")!;
  return { x: free.x, y: free.y };
}
