import type { ImageTile } from "../scene";

// The offset and repeat are both distances in the picture's local coordinates.
export function scaledTile(tile: ImageTile, scale: number): ImageTile {
  return {
    ...tile, x: tile.x * scale, y: tile.y * scale,
    width: tile.width * scale, height: tile.height * scale,
  };
}
