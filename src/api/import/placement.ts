import type { Box, Point, Scene } from "../scene";

export type Space = Box & { rotation: number; labelOffset?: Point; axes: [number, number, number, number] };
type Layer = Scene["objects"][string];

// The text frame can be off-center inside the shape. DrawingML rotates
// both around the shape center, while each editor layer has its own pivot.
export function rotatedOffset({x, y}: Point, degrees: number) {
  const angle = degrees * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

// DrawingML stores offsets in the immediate group's coordinate system. The
// scene stores centers in slide space and dimensions along the group's axes.
function localBox(layer: Layer, { axes, labelOffset }: Space) {
  const [a, b, c, d] = axes;
  const determinant = a * d - b * c;
  const delta = labelOffset && rotatedOffset(labelOffset, layer.rotation ?? 0);
  const cx = layer.x + layer.width / 2 - (delta?.x ?? 0);
  const cy = layer.y + layer.height / 2 - (delta?.y ?? 0);
  const width = layer.width / Math.hypot(a, b), height = layer.height / Math.hypot(c, d);
  return {
    x: (d * cx - c * cy) / determinant - width / 2,
    y: (a * cy - b * cx) / determinant - height / 2,
    // A reflection reverses the direction of a turn in slide space.
    width, height, rotation: (layer.rotation ?? 0) * (determinant < 0 ? -1 : 1),
  };
}

// A diagonal transpose is a quarter turn with one axis reversed.
// DrawingML applies the flips before rotating around the picture center.
export function picturePlacement(box: Box & { rotation: number },
  image: Extract<Layer["content"], { kind: "image" }>, reflected = false) {
  const x = !!image.mirror?.[0], y = !!image.mirror?.[1] !== reflected;
  const pictureAxes: [boolean, boolean] = image.transpose ? [y, !x] : [x, y];
  if (!image.transpose) return { pictureAxes, box };
  const shift = (box.width - box.height) / 2;
  return { pictureAxes, box: {
    x: Math.round(box.x + shift), y: Math.round(box.y - shift),
    width: box.height, height: box.width, rotation: box.rotation + 90 * 60000,
  } };
}

// Subtracting the two projections cancels group translation, text insets
// and path normalization. Round once at the boundary to integer EMUs.
export function placement(space: Space, before: Layer, after: Layer) {
  const start = localBox(before, space);
  const end = localBox(after, space);
  return {
    x: Math.round(space.x + end.x - start.x),
    y: Math.round(space.y + end.y - start.y),
    width: Math.round(space.width + end.width - start.width),
    height: Math.round(space.height + end.height - start.height),
    rotation: Math.round((space.rotation + end.rotation - start.rotation) * 60000),
  };
}
