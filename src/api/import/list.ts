import { measureMarkerWidth } from "../../components/text-metrics";
import { fontName } from "../media/document-fonts";
import { STRINGS } from "../../assets/strings.js";
import { type Bullet } from "../style";
import { paragraphDepth } from "./paragraphs";
import { child } from "./xml";
import { property } from "./write-paint";
import type { Lettering } from "./write-text";

const markers = STRINGS.properties.markers;

// DrawingML indexes paragraphs from zero but names list levels from one.
// A paragraph may override only one field, leaving the rest to the layout.
export function paragraphStyle(paragraph: Element | undefined, sources: Element[]) {
  const props = child(paragraph, "pPr");
  const depth = paragraphDepth(props);
  const level = "lvl" + (depth + 1) + "pPr";
  const cascade = [props];
  for (const source of sources) {
    const list = child(child(source, "txBody"), "lstStyle") ?? source;
    cascade.push(child(list, level), child(list, "defPPr"));
  }
  return { depth, cascade, defaults: cascade.map(node => child(node, "defRPr")) };
}

export function readBullet(...cascade: (Element | undefined)[]): Bullet {
  const props = cascade.find(node => child(node, "buNone") || child(node, "buChar") ||
    child(node, "buAutoNum") || child(node, "buBlip"));
  if (child(props, "buAutoNum")) return "number";
  const char = child(props, "buChar")?.getAttribute("char");
  if (!char) return "none";
  return (Object.keys(markers) as Bullet[]).find(key => markers[key] === char) ?? "disc";
}

// DrawingML stores the level and hanging indent on the paragraph. The
// editor uses leading tabs, which count toward inline formatting offsets.
export function writeBullet(paragraph: Element, depth: number, format: Lettering, row?: { marker: string; anchor: string }) {
  const { type, previous, scale } = format;
  const bullet = type.bullet ?? "none";
  const props = property(paragraph, "pPr", []);
  const gutter = Math.round((type.size + (type.bulletGap ?? type.size / 2)) / scale);
  if (bullet !== "none") {
    props.setAttribute("lvl", String(depth));
    props.setAttribute("marL", String((depth + 1) * gutter));
    const offset = row?.anchor === "end" ? Math.round((type.size - measureMarkerWidth(type, row.marker)) / scale) : 0;
    props.setAttribute("indent", String(offset - gutter));
  } else {
    for (const attr of ["lvl", "marL", "indent"]) props.removeAttribute(attr);
  }
  if (previous?.bullet === bullet && readBullet(props) === bullet && previous.bulletFont === type.bulletFont) return;
  for (const node of Array.from(props.children)) {
    if (node.localName.startsWith("bu")) node.remove();
  }
  const before = ["lnSpc", "spcBef", "spcAft"];
  if (bullet !== "none" && (type.bulletFont || previous?.bulletFont)) {
    if (type.bulletFont) property(props, "buFont", before).setAttribute("typeface", fontName(type.bulletFont));
    else property(props, "buFontTx", before);
    before.push("buFont", "buFontTx");
  }
  if (bullet === "none") property(props, "buNone", before);
  else if (bullet === "number") property(props, "buAutoNum", before).setAttribute("type", "arabicPeriod");
  else property(props, "buChar", before).setAttribute("char", markers[bullet]);
}
