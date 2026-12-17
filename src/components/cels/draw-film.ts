import { projectFilm } from "../../api/cels/film";

// Project the same captured pixels on both sides of the fold. Round shared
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
    if (!dx || Math.max(c.x, next.x) <= 0) return;
    const angle = (c.angle + next.angle) / 2;
    const h = height * (next.scale + c.scale) / 2, y = pad + (height - h) / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.sign(dx), 1);
    const w = Math.abs(dx);
    if (dx < 0) {
      ctx.fillStyle = paper;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.8;
    }
    ctx.drawImage(sheet, c.source, 0, next.source - c.source, height, 0, 0, w, h);
    ctx.fillStyle = tint;
    ctx.globalAlpha = 0.24 * Math.sin(angle) ** 2;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = paper;
    ctx.globalAlpha = 0.46 * Math.max(0, Math.cos(angle - 1.9)) ** 32;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  });
}
