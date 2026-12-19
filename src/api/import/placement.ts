import type { Box, Point, Scene } from "../scene";

export type Space = Box & { rotation: number; labelOffset?: Point; pictureFrame?: Box; axes: [number, number, number, number] };
type Layer = Scene["objects"][string];

// The text frame can be off-center inside the shape. DrawingML rotates
// both around the shape center, while each editor layer has its own pivot.
export function rotatedOffset({x, y}: Point, degrees: number) {
  const angle = degrees * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

// The visible picture occupies only part of its shape. Express its center
// offset and the outer size in visible picture units so edits scale both.
export function pictureFrame(box: Box, frame: Box, image: Extract<Layer["content"], {kind:"image"}>, angle: number) {
  const [mx, my] = image.mirror ?? [];
  const { x, y, width, height } = frame;
  const offset = rotatedOffset({
    x: (mx ? -1 : 1) * box.width * (image.transpose ? y : x),
    y: (my ? -1 : 1) * box.height * (image.transpose ? x : y),
  }, angle);
  return { ...offset, width: box.width * (image.transpose ? height : width),
    height: box.height * (image.transpose ? width : height) };
}

// DrawingML stores offsets in the immediate group's coordinate system. The
// scene stores centers in slide space and dimensions along the group's axes.
function localBox(layer: Layer, { axes, labelOffset, pictureFrame: frame }: Space) {
  const [a, b, c, d] = axes;
  const determinant = a * d - b * c;
  const picture = frame && layer.content.kind === "image"
    ? pictureFrame(layer, frame, layer.content, layer.rotation ?? 0) : undefined;
  const delta = picture ?? (labelOffset && rotatedOffset(labelOffset, layer.rotation ?? 0));
  const cx = layer.x + layer.width / 2 - (delta?.x ?? 0);
  const cy = layer.y + layer.height / 2 - (delta?.y ?? 0);
  const size = picture ?? layer;
  // picturePlacement swaps dimensions after this projection. Match each
  // dimension to its eventual group axis before removing the group scale.
  const swap = layer.content.kind === "image" && layer.content.transpose;
  const sx = Math.hypot(a, b), sy = Math.hypot(c, d);
  const width = size.width / (swap ? sy : sx), height = size.height / (swap ? sx : sy);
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
