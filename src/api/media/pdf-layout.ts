import { defaultJoin } from "../style";
import type { Item, SceneTransition } from "../../components/scene";
import { incoming } from "../path";
import { sameGradient } from "../gradient";
import type { Artwork } from "./pdf";

export type Layout = { width: number; height: number; items: Artwork[] };

// A page may move, rotate and scale as a unit. Derive its transform from
// its largest member so hairlines cannot amplify round-off after reloading.
export function pageTransform(layout: Layout, members: Item[], changes?: SceneTransition["changes"]) {
  if (!members.length || layout.items.length !== members.length) return;
  const index = layout.items.reduce(
    (best, o, i, all) => (o.width * o.height > all[best].width * all[best].height ? i : best),
    0,
  );
  const a = layout.items[index],
    b = members[index];
  const scale = b.width / a.width;
  const angle = (b.rotation ?? 0) - (a.rotation ?? 0);
  const matrix = new DOMMatrix()
    .translate(b.x + b.width / 2, b.y + b.height / 2)
    .rotate(angle)
    .scale(scale)
    .translate(-a.x - a.width / 2, -a.y - a.height / 2);
  const near = (n: number, m: number) => Math.abs(n - m) < 0.001;
  for (const [i, item] of members.entries()) {
    // ScenePose applies these effects after geometry and color sampling.
    // Even a fully visible pose can be partway through a wipe or blink.
    const change = changes?.[item.id];
    if (change && (change.show !== undefined || change.paragraphs || change.appear || change.disappear ||
        change.emphasisTiming || change.timing?.blinks || change.timing?.flash ||
        change.timing?.temporaryOpacity !== undefined)) return;
    const ref = layout.items[i],
      style = item.style,
      type = style?.typography,
      original = ref.style?.typography;
    if (
      item.pdfIndex !== i ||
      item.show === false || item.reveal || item.paragraphs?.some(value => value !== 1) ||
      item.stretch?.some(value => value !== 1) ||
      style?.radius || (style?.effect && style.effect !== "none") || (style?.blend ?? "normal") !== (ref.style?.blend ?? "normal") ||
      !sameGradient(style?.gradient, ref.style?.gradient) ||
      item.frame ||
      item.content?.kind !== ref.content.kind ||
      !near(item.width, scale * ref.width) ||
      !near(item.height, scale * ref.height) ||
      !near(item.opacity ?? 1, ref.opacity ?? 1) ||
      !near(((item.rotation ?? 0) - (ref.rotation ?? 0) - angle) % 360, 0)
    )
      return;
    const center = matrix.transformPoint({ x: ref.x + ref.width / 2, y: ref.y + ref.height / 2 });
    if (!near(item.x + item.width / 2, center.x) || !near(item.y + item.height / 2, center.y)) return;
    if (
      ref.style &&
      (!style ||
        style.fill !== ref.style.fill ||
        style.stroke !== ref.style.stroke ||
        (style.strokeJoin ?? defaultJoin(ref.content.kind)) !== (ref.style.strokeJoin ?? defaultJoin(ref.content.kind)) ||
        (style.miterLimit ?? 10) !== (ref.style.miterLimit ?? 10) ||
        !near(style.strokeWidth, Math.min(100, ref.style.strokeWidth * scale)))
    )
      return;
    if (item.content.kind === "text" && ref.content.kind === "text" && original) {
      if (
        item.content.text !== ref.content.text ||
        !type ||
        (type.font !== original.font && type.font !== "Arial" && type.font !== `pdf:${item.pdf}#${original.font}`) ||
        type.face !== original.face ||
        !near(type.size, Math.max(1, Math.min(1024, original.size * scale))) ||
        type.runs?.length ||
        type.underline ||
        type.strikethrough || type.kerning === false ||
        type.mirror?.some(Boolean) ||
        type.transpose ||
        type.align !== original.align ||
        type.vertical !== original.vertical ||
        type.lineHeight !== original.lineHeight ||
        type.letterSpacing !== original.letterSpacing ||
        type.casing !== original.casing ||
        (type.bullet && type.bullet !== "none") ||
        (style?.background && style.background !== "#00000000")
      )
        return;
    }
    if (item.content.kind === "image" && ref.content.kind === "image") {
      const image = item.content, source = ref.content;
      const tile = image.tile, cell = source.tile;
      if (!!image.pathCrop !== !!source.pathCrop) return;
      if (!!tile?.enabled !== !!cell?.enabled) return;
      if (tile?.enabled && cell && (tile.flipX !== cell.flipX || tile.flipY !== cell.flipY ||
          !near(tile.x, cell.x * scale) || !near(tile.y, cell.y * scale) ||
          !near(tile.width, cell.width * scale) || !near(tile.height, cell.height * scale))) return;
      if (source.src ? source.src !== image.src : !ref.raster?.matches.has(image.src)) return;
      if ((image.shear ?? 0) !== (source.shear ?? 0) || !!image.transpose !== !!source.transpose ||
          !!image.mirror?.[0] !== !!source.mirror?.[0] || !!image.mirror?.[1] !== !!source.mirror?.[1] ||
          (image.crop ?? [0, 0, 0, 0]).some((value, side) => value !== (source.crop?.[side] ?? 0))) return;
      if (style && (style.strokeWidth || style.fill !== "#00000000" || style.oval ||
          style.brightness || style.contrast || style.grayscale)) return;
    }
    if (item.content.kind === "path" && ref.content.kind === "path") {
      const path = ref.content;
      if (
        item.content.closed !== path.closed ||
        item.content.nodes.length !== path.nodes.length ||
        (style?.startCap ?? "round") !== (ref.style?.startCap ?? "round") ||
        (style?.endCap ?? "round") !== (ref.style?.endCap ?? "round")
      )
        return;
      for (const [j, n] of item.content.nodes.entries()) {
        const p = path.nodes[j];
        if (!near(n.x, p.x) || !near(n.y, p.y) || !!n.straight !== !!p.straight || !!n.move !== !!p.move) return;
        if (!near(n.handle?.x ?? 0, p.handle?.x ?? 0) || !near(n.handle?.y ?? 0, p.handle?.y ?? 0)) return;
        // A missing tangent mirrors the outgoing one. An explicit zero breaks that link.
        if (n.incoming !== p.incoming) {
          const a = incoming(n), b = incoming(p);
          if (!near(a?.x ?? 0, b?.x ?? 0) || !near(a?.y ?? 0, b?.y ?? 0)) return;
        }
      }
    }
  }
  return matrix;
}
