import type { Box } from "../scene";

// In screen space the bound edge stays still. The free edge swings up,
// compressing the ink near the curl and lifting its upper corner first.
export function projectFilm({ x, y, width, height }: Box, lift: number) {
  const bend = Math.sin(Math.PI * lift);
  const extent = width * (1 - lift);
  const strips = 48;
  return Array.from({ length: strips + 1 }, (_, i) => {
    const u = i / strips;
    const curl = bend * u * u;
    const scale = 1 + 0.075 * curl;
    return {
      source: x + u * width,
      x: x + extent * (u + 0.36 * bend * (u - u ** 3)),
      y: y - height * (0.065 * curl + 0.016 * bend * Math.sin(Math.PI * u)),
      scale, curl,
    };
  });
}
