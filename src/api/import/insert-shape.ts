import { tileExtent } from "./tile-size";
import { officeTextBox } from "./text-placement";
import { formula } from "./write-equation";
import { STRINGS } from "../../assets/strings.js";
import type { Insertion } from "./write-slide";
import type { Scene } from "../scene";
import { defaultJoin, defaultCircle, defaultPath, defaultText, transparent } from "../style";
import { property } from "./write-paint";
import { arcPreset, writeCorners, writeEnds, writeShape, type Revision } from "./write-shape";
import { picturePlacement, rotatedOffset } from "./placement";
import { setPictureCrop, setPictureOpacity, supportedPicture } from "./write-pictures";
import { writePageField } from "./page-field";
import { child, officeRelationships } from "./xml";

type Layer = Scene["objects"][string];

export function presentationNode(parent: Element, tag: string, attributes: Record<string, string | number> = {}) {
  const node = parent.ownerDocument.createElementNS(parent.namespaceURI, "p:" + tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent.append(node);
  return node;
}

// All dimensions use the presentation's actual EMUs per canvas unit.
// A line's ordered endpoints determine both its bounds and its arrow direction.
export function shapePlan(item: Layer, scale: number) {
  const { content, rotation = 0 } = item;
  const style = item.style ?? (content.kind === "text" ? defaultText : content.kind === "path" ? defaultPath : defaultCircle);
  if (item.frame || item.pdf || item.show === false || item.paragraphs?.length ||
      (style.effect && style.effect !== "none") || (style.blend && style.blend !== "normal") ||
      (style.gradient && style.gradient.kind !== "none" && (content.kind === "image" || content.kind === "math"))) return;
  const color = (value: string) => {
    if (item.opacity == null || item.opacity === 1) return value;
    const alpha = Math.round(parseInt(value.slice(7) || "ff", 16) * item.opacity);
    return value.slice(0, 7) + alpha.toString(16).padStart(2, "0");
  };
  // Build-per-slide export receives the final box but original paint metrics.
  const [sx, sy] = item.stretch ?? [1, 1];
  if (sx !== sy && (content.kind === "text" || style.strokeWidth || style.radius)) return;
  const radius = Math.min(.5, (style.radius ?? 0) * sx / Math.min(item.width, item.height));
  const emu = (n: number) => Math.round(n / scale);
  const box = { x: emu(item.x), y: emu(item.y), width: emu(item.width), height: emu(item.height), rotation: Math.round(rotation * 60000) };
  const change: Revision = { box, fill: color(style.fill), stroke: style.strokeWidth ? color(style.stroke) : transparent, weight: emu(style.strokeWidth * sx) };
  if (content.kind === "rectangle" || content.kind === "path") {
    change.join = { kind: style.strokeJoin ?? defaultJoin(content.kind), limit: style.miterLimit ?? 10 };
  }
  if (style.gradient && style.gradient.kind !== "none" && (content.kind !== "path" || content.closed)) {
    change.gradient = { ...style.gradient, color: color(style.gradient.color),
      stops: style.gradient.stops?.map(stop => ({ ...stop, color: color(stop.color) })) };
  }
  if (content.kind === "image") {
    if (content.shear || !supportedPicture.test(content.src)) return;
    if (content.transpose || content.mirror) Object.assign(change, picturePlacement(box, content));
    change.fill = color(item.style?.fill ?? transparent);
    return { change, preset: style.radius ? "roundRect" : "rect", label: STRINGS.media.image,
      radius };
  }
  if (content.kind === "math") {
    change.equation = formula(content.source, item, scale, color(item.style?.fill ?? defaultText.fill));
    if (!change.equation) return;
    change.fill = transparent;
    return { change, preset: "rect", label: STRINGS.equation.label };
  }
  if (content.kind === "circle") {
    if (content.arc) change.arc = arcPreset(content.arc);
    return { change, preset: change.arc?.preset ?? "ellipse", label: STRINGS.editor.circle };
  }
  if (content.kind === "rectangle") {
    return { change, preset: radius ? "roundRect" : "rect", radius, label: STRINGS.editor.rectangle };
  }
  if (content.kind === "path" && content.tool === "line" && content.nodes.length === 2) {
    const [a, b] = content.nodes;
    change.fill = transparent;
    box.x += emu(Math.min(a.x, b.x) * item.width);
    box.y += emu(Math.min(a.y, b.y) * item.height);
    box.width = emu(Math.abs(a.x - b.x) * item.width);
    box.height = emu(Math.abs(a.y - b.y) * item.height);
    return { change, preset: "line", flipH: a.x > b.x, flipV: a.y > b.y, label: STRINGS.editor.line };
  }
  if (content.kind === "path") {
    if (!content.closed) change.fill = transparent;
    change.curve = content;
    return { change, preset: "curve", label: STRINGS.editor[content.tool] };
  }
  if (content.kind !== "text" || !style.typography) return;
  const type = style.typography;
  if (type.transpose || type.mirror?.some(Boolean) || type.font.startsWith("pdf:")) return;
  // The shape paints the background. Only the glyphs receive the outline.
  change.fill = color(style.background ?? transparent);
  change.stroke = transparent;
  change.weight = 0;
  change.text = content.text;
  change.lettering = { scale: scale / sy, fill: color(style.fill),
    outline: { color: color(style.stroke), width: style.strokeWidth },
    type: { ...type,
      runs: type.runs?.map(run => ({ ...run,
        fill: run.fill && color(run.fill), stroke: run.stroke && color(run.stroke),
      })) } };
  return { change, preset: "rect", label: STRINGS.editor.text };
}

export function insertShape(tree: Element, { item, name, caption, pageNumber, extent }: Insertion, id: number, scale: number, before?: Element, links?: Map<string, string>) {
  const plan = shapePlan(item, scale);
  if (!plan) return false;
  const picture = item.content.kind === "image";
  const shape = presentationNode(tree, picture ? "pic" : "sp");
  tree.insertBefore(shape, before ?? child(tree, "extLst") ?? null);
  const nv = presentationNode(shape, picture ? "nvPicPr" : "nvSpPr");
  const meta = presentationNode(nv, "cNvPr");
  meta.setAttribute("id", String(id));
  meta.setAttribute("name", name ?? plan.label + " " + id);
  const flags = presentationNode(nv, picture ? "cNvPicPr" : "cNvSpPr");
  presentationNode(nv, "nvPr");
  if (item.content.kind === "image") {
    const link = links?.get(item.content.src);
    if (!link) return false;
    const fill = presentationNode(shape, "blipFill");
    const image = property(fill, "blip", []);
    image.setAttributeNS(officeRelationships, "r:embed", link);
    setPictureOpacity(image, item.opacity ?? 1);
    if (item.content.crop) setPictureCrop(fill, item.content.crop);
    const tile = item.content.tile;
    if (tile?.enabled) {
      if (!extent) return false;
      const repeat = property(fill, "tile", ["blip", "srcRect"]);
      const size = tileExtent(extent, scale, item.content.crop);
      const attrs = {
        algn:"tl", flip: ((tile.flipX ? "x" : "") + (tile.flipY ? "y" : "")) || "none",
        tx:Math.round(tile.x/scale), ty:Math.round(tile.y/scale),
        sx:Math.max(1, Math.round(100000*tile.width/size.width)),
        sy:Math.max(1, Math.round(100000*tile.height/size.height)),
      };
      for (const [k,v] of Object.entries(attrs)) repeat.setAttribute(k, String(v));
    } else property(property(fill, "stretch", ["blip", "srcRect"]), "fillRect", []);
  }
  const props = presentationNode(shape, "spPr");
  const geometry = property(props, "prstGeom", []);
  geometry.setAttribute("prst", plan.preset);
  if (plan.radius) writeCorners(geometry, plan.radius);
  else property(geometry, "avLst", []);
  const insets = { lIns: 0, tIns: 0, rIns: 0, bIns: 0 };
  if (caption) {
    const text = shapePlan(caption.item, scale)?.change;
    const outer = plan.change.box, inner = text?.box;
    if (!text?.lettering || !inner || !outer) return false;
    plan.change.text = text.text;
    plan.change.lettering = text.lettering;
    insets.lIns = inner.x - outer.x;
    insets.tIns = inner.y - outer.y;
    insets.rIns = outer.width - inner.width - insets.lIns;
    insets.bIns = outer.height - inner.height - insets.tIns;
  }
  if (plan.change.lettering && plan.change.text && plan.change.box) {
    const box = caption?.item ?? item;
    const source = officeTextBox(box, plan.change.lettering.type, plan.change.text, scale, "fixed", "write");
    const dy = Math.round(source.y / scale) - Math.round(box.y / scale);
    if (caption) {
      insets.tIns += dy;
      insets.bIns -= dy;
    } else {
      const offset = rotatedOffset({x: 0, y: dy}, item.rotation ?? 0);
      plan.change.box.x += Math.round(offset.x);
      plan.change.box.y += Math.round(offset.y);
    }
  }
  if (plan.change.lettering || plan.change.equation) {
    if (!caption) flags.setAttribute("txBox", "1");
    const body = presentationNode(shape, "txBody");
    const settings = property(body, "bodyPr", []);
    for (const [key, value] of Object.entries(insets)) settings.setAttribute(key, String(value));
    settings.setAttribute("wrap", "square");
    property(settings, "noAutofit", []);
    property(body, "p", ["bodyPr"]);
  }
  if (!writeShape(shape, plan.change)) return false;
  if (pageNumber && !writePageField(child(child(shape, "txBody"), "p"))) return false;
  if (plan.flipH) child(props, "xfrm")!.setAttribute("flipH", "1");
  if (plan.flipV) child(props, "xfrm")!.setAttribute("flipV", "1");
  if (item.content.kind === "path" && !item.content.closed) {
    writeEnds(child(props, "ln")!, item.style ?? defaultPath);
  }
  return true;
}
