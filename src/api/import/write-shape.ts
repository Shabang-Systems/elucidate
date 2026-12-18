import { writeCells, type CellEdit } from "./write-table";
import { writeEquation, type Formula } from "./write-equation";
import type { ObjectStyle } from "../style";
import type { PathContent } from "../path";
import type { ImageCrop } from "../scene";
import { setPictureCrop, setPictureOpacity } from "./write-pictures";
import { writeCurve } from "./curve";
import type { Lettering } from "./write-text";
import { writeParagraphs } from "./write-paragraphs";
import { property, writeFill } from "./write-paint";
import { child } from "./xml";
import type { placement } from "./placement";

type LineEnds = Pick<ObjectStyle, "startCap" | "endCap" | "startCapSize" | "endCapSize">;

export function writeEnds(line: Element, ends: LineEnds) {
  const {startCap: start = "round", endCap: end = "round"} = ends;
  line.setAttribute("cap", start === "square" || end === "square" ? "sq" : start === "round" || end === "round" ? "rnd" : "flat");
  for (const [tag, cap, size] of [["headEnd", start, ends.startCapSize], ["tailEnd", end, ends.endCapSize]] as const) {
    const plain = cap === "round" || cap === "flat" || cap === "square";
    if (plain && !child(line, tag)) continue;
    const marker = property(line, tag, ["noFill", "solidFill", "gradFill", "pattFill", "prstDash", "custDash", "round", "bevel", "miter", "headEnd"]);
    marker.setAttribute("type", plain ? "none" : cap === "dot" ? "oval" : cap);
    if (size) {
      marker.setAttribute("w", size.width);
      marker.setAttribute("len", size.length);
    }
  }
}

export function writeCorners(geometry: Element, ratio: number) {
  const list = property(geometry,"avLst",[]);
  const adj = Array.from(list.children).find(item => item.getAttribute("name") === "adj");
  geometry.setAttribute("prst", ratio ? "roundRect" : "rect");
  if (ratio) {
    const guide = adj ?? list.ownerDocument.createElementNS(list.namespaceURI, "a:gd");
    guide.setAttribute("name","adj");
    guide.setAttribute("fmla","val " + Math.round(ratio * 100000));
    if (!adj) list.append(guide);
  } else if (adj) list.removeChild(adj);
}

export type Revision = { cornerRatio?: number; pictureCrop?: ImageCrop; cells?: CellEdit[]; pictureAxes?: [boolean, boolean]; gradient?: ObjectStyle["gradient"]; ends?: LineEnds; equation?: Formula; pictureOpacity?: number; curve?: PathContent; box?: ReturnType<typeof placement>; text?: string; lettering?: Lettering; fill?: string; stroke?: string; weight?: number };

export function writeShape(shape: Element, change: Revision) {
  if (change.cells) {
    if (change.box) {
      const offset = child(child(shape,"xfrm"),"off");
      if (!offset) return false;
      offset.setAttribute("x", String(change.box.x));
      offset.setAttribute("y", String(change.box.y));
    }
    return writeCells(shape, change.cells);
  }
  const props = child(shape, "spPr");
  if (!props) return false;
  if (change.pictureCrop || change.pictureOpacity !== undefined) {
    const fill = child(shape, "blipFill") ?? child(props, "blipFill");
    const image = child(fill, "blip");
    if (!fill || !image) return false;
    if (change.pictureCrop) setPictureCrop(fill, change.pictureCrop);
    if (change.pictureOpacity !== undefined) setPictureOpacity(image, change.pictureOpacity);
  }
  if (change.fill && child(props,"blipFill")) return false;
  if (change.cornerRatio !== undefined) {
    const geometry = child(props,"prstGeom");
    if (!geometry || !["rect","roundRect"].includes(geometry.getAttribute("prst") ?? "")) return false;
    writeCorners(geometry, change.cornerRatio);
  }
  if (change.curve) writeCurve(props, change.curve);
  if (change.fill) writeFill(props, change.fill, change.gradient);
  if (change.ends || change.stroke || change.weight !== undefined) {
    const line = property(props, "ln", ["xfrm", "prstGeom", "custGeom", "solidFill", "gradFill", "noFill", "pattFill", "blipFill", "grpFill"]);
    if (change.stroke) writeFill(line, change.stroke);
    if (change.ends) writeEnds(line, change.ends);
    if (change.weight !== undefined) line.setAttribute("w", String(change.weight));
  }
  if (change.pictureAxes) {
    const transform = property(props, "xfrm", []);
    const [horizontal, vertical] = change.pictureAxes;
    transform.setAttribute("flipH", horizontal ? "1" : "0");
    transform.setAttribute("flipV", vertical ? "1" : "0");
  }
  if (change.box) {
    const box = change.box;
    const transform = property(props, "xfrm", []);
    const offset = property(transform, "off", []);
    const extent = property(transform, "ext", ["off"]);
    offset.setAttribute("x", String(box.x));
    offset.setAttribute("y", String(box.y));
    extent.setAttribute("cx", String(box.width));
    extent.setAttribute("cy", String(box.height));
    if (box.rotation || transform.hasAttribute("rot")) transform.setAttribute("rot", String(box.rotation));
  }
  if (change.equation) {
    const body = child(shape, "txBody");
    if (!body) return false;
    writeEquation(body, change.equation);
  }
  if (change.text === undefined) return true;
  const body = child(shape,"txBody");
  if (!body) return false;
  // Edited runs already carry their effective point size. PowerPoint would
  // apply the original fitting reduction a second time when reopening.
  if (change.lettering) {
    const bodyProps = property(body, "bodyPr", []);
    const { type, previous } = change.lettering;
    if (type.vertical !== previous?.vertical) {
      bodyProps.setAttribute("anchor", { top: "t", middle: "ctr", bottom: "b" }[type.vertical]);
    }
    const fit = child(bodyProps, "normAutofit");
    if (fit) fit.replaceWith(body.ownerDocument.createElementNS(fit.namespaceURI, "a:noAutofit"));
  }
  return writeParagraphs(body, change.text, change.lettering);
}
