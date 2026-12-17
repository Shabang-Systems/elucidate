import { projectFilm } from "../../api/cels/film";

// Skew the ink with the centerline of each strip. Round shared
// strip boundaries once in device pixels to avoid seams through the ink.
export function drawFilm(ctx: CanvasRenderingContext2D, sheet: HTMLCanvasElement, previous: HTMLCanvasElement,
  lift: number, paper: string, tint: string) {
  const { width, height } = sheet;
  const canvas = ctx.canvas;
  const pad = (canvas.height - height) / 2;
  const columns = projectFilm({ x: 0, y: pad, width, height }, lift);
  const edge = Math.min(width, Math.max(0, Math.round(Math.max(...columns.map(c => c.x)))));
  ctx.clearRect(0, 0, width, canvas.height);
  if (edge < width) ctx.drawImage(previous, edge, 0, width - edge, height, edge, pad, width - edge, height);
  const shadow = ctx.createLinearGradient(edge, 0, edge + width * 0.075, 0);
  shadow.addColorStop(0, tint);
  shadow.addColorStop(1, "transparent");
  ctx.fillStyle = shadow;
  ctx.globalAlpha = 0.25 * Math.sin(lift * Math.PI);
  ctx.fillRect(edge, pad, width - edge, height);
  ctx.globalAlpha = 1;
  columns.slice(1).forEach((next, i) => {
    const c = columns[i], x = Math.round(c.x), dx = Math.round(next.x) - x;
    if (dx <= 0) return;
    const curl = (c.curl + next.curl) / 2;
    const h = height * (next.scale + c.scale) / 2;
    const slope = (next.y - c.y + height * (next.scale - c.scale) / 2) / dx;
    ctx.save();
    ctx.transform(1, slope, 0, 1, x, c.y + (height * c.scale - h) / 2);
    ctx.fillStyle = paper;
    ctx.globalAlpha = 0.05 * curl;
    ctx.fillRect(0, 0, dx, h);
    ctx.globalAlpha = 1;
    ctx.drawImage(sheet, c.source, 0, next.source - c.source, height, 0, 0, dx, h);
    ctx.fillStyle = tint;
    ctx.globalAlpha = 0.18 * curl ** 3;
    ctx.fillRect(0, 0, dx, h);
    ctx.fillStyle = paper;
    ctx.globalAlpha = 0.26 * Math.exp(-75 * (curl - 0.65) ** 2);
    ctx.fillRect(0, 0, dx, h);
    ctx.restore();
  });
}
