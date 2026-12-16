import type { Box, Scene } from "./scene";

export type SpacingHint = { field: "padding" | "margin" | "gapX" | "gapY"; side?: number };
export type Insets = [number, number, number, number];
export type Layout = {
  mirror?: [boolean, boolean];
  direction: "row" | "column";
  justify: "start" | "center" | "end" | "spaceBetween" | "spaceAround" | "spaceEvenly";
  align: "start" | "center" | "end" | "stretch";
  wrap: boolean;
  gapX: number;
  gapY: number;
  padding: Insets;
  clip: boolean;
  radius: number;
};

export type Mode = "fill" | "fixed" | "hug";
export type Sizing = {
  width: Mode;
  height: Mode;
  basisWidth: number;
  basisHeight: number;
  weight: number;
  margin: Insets;
};

export type LayoutEdit = { type: "setLayout"; id: string; layout?: Layout; sizing?: Sizing };
export const defaultLayout: Layout = {
  direction: "row", justify: "start", align: "stretch", wrap: false,
  gapX: 0, gapY: 0, padding: [0, 0, 0, 0], clip: false, radius: 0,
};

export function inset(box: Box, [top, right, bottom, left]: Insets, direction = 1): Box {
  return {
    x: box.x + left * direction, y: box.y + top * direction,
    width: Math.max(0, box.width - (left + right) * direction),
    height: Math.max(0, box.height - (top + bottom) * direction),
  };
}

export function frameChildren(scene: Scene, id: string) {
  return scene.objectOrder.filter(key => scene.objects[key].frame === id);
}

// Object order is a preorder traversal, so each parent precedes its children.
export function subtree(scene: Scene, ids: readonly string[]) {
  const result = new Set(ids);
  for (const id of scene.objectOrder) {
    const { frame, parent } = scene.objects[id];
    if ((frame && result.has(frame)) || (parent && result.has(parent))) result.add(id);
  }
  return result;
}
