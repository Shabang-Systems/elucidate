import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { Box } from "../scene";

// Work in sheet widths. The camera sees exactly the slide at z = 0.
// The travelling fold rolls a half cylinder, then runs flat on its reverse.
// Sample by arc length so neither face stretches as the fold passes a mark.
export function projectFilm({ x, y, width, height }: Box, lift: number) {
  const lens = 3.8, aspect = width / height;
  const camera = new PerspectiveCamera(MathUtils.radToDeg(2 * Math.atan(0.5 / aspect / lens)), aspect, 0.1, 10);
  camera.position.z = lens;
  camera.updateMatrixWorld();
  const radius = 0.22;
  const fold = 1 - lift * (1 + radius);
  const start = Math.max(0, fold), end = Math.min(1, fold + radius * Math.PI);
  const stops = [0];
  if (start > 0) stops.push(start);
  for (let i = 1; i <= 72 && end > start; i++) stops.push(start + (end - start) * i / 72);
  if (end < 1) stops.push(1);

  return stops.map(u => {
    const angle = MathUtils.clamp((u - fold) / radius, 0, Math.PI);
    const surface = angle === 0 ? u : fold + radius * Math.sin(angle) - Math.max(0, u - end);
    const z = radius * (1 - Math.cos(angle));
    const point = new Vector3(surface - 0.5, 0.5 / aspect, z).project(camera);
    return {
      source: x + u * width, x: x + (1 + point.x) * width / 2,
      y: y + (1 - point.y) * height / 2, scale: point.y, angle,
    };
  });
}
