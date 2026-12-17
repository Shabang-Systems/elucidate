import { STRINGS } from "../../assets/strings.js";
import type { Bullet } from "../style";
import { child } from "./xml";
import { property } from "./write-paint";
import type { Lettering } from "./write-text";

const markers = STRINGS.properties.markers;

export function readBullet(props?: Element): Bullet {
  if (child(props, "buAutoNum")) return "number";
  const char = child(props, "buChar")?.getAttribute("char");
  if (!char) return "none";
  return (Object.keys(markers) as Bullet[]).find(key => markers[key] === char) ?? "disc";
}

// DrawingML stores the level and hanging indent on the paragraph. The
// editor uses leading tabs, which count toward inline formatting offsets.
export function writeBullet(paragraph: Element, depth: number, format: Lettering) {
  const { type, previous, scale } = format;
  const bullet = type.bullet ?? "none";
  const props = property(paragraph, "pPr", []);
  const gutter = Math.round((type.size + (type.bulletGap ?? type.size / 2)) / scale);
  if (bullet !== "none") {
    props.setAttribute("lvl", String(depth));
    props.setAttribute("marL", String((depth + 1) * gutter));
    props.setAttribute("indent", String(-gutter));
  } else {
    for (const attr of ["lvl", "marL", "indent"]) props.removeAttribute(attr);
  }
  if (previous?.bullet === bullet && readBullet(props) === bullet) return;
  for (const node of Array.from(props.children)) {
    if (node.localName.startsWith("bu")) node.remove();
  }
  const before = ["lnSpc", "spcBef", "spcAft"];
  if (bullet === "none") property(props, "buNone", before);
  else if (bullet === "number") property(props, "buAutoNum", before).setAttribute("type", "arabicPeriod");
  else property(props, "buChar", before).setAttribute("char", markers[bullet]);
}
