import { portableFont } from "../media/font-family";
import { drawingColor } from "./drawing-color";
import { child, first, num, percentage } from "./xml";
import { transparent, type ObjectStyle, type Gradient } from "../style";

export class Palette {
  private colors: Map<string,string>;
  private styles?: Element;
  constructor(private theme: Element, master: Element, readonly fonts = new Map<string, string>(), layout?: Element, slide?: Element) {
    this.styles = first(theme, "fmtScheme");
    const scheme = new Map<string,string>();
    for (const c of first(theme, "clrScheme")?.children ?? []) {
      const node = c.firstElementChild;
      const rgb = node && drawingColor(node,scheme,"");
      if (rgb) scheme.set(c.localName,rgb.slice(1));
    }
    // Resolve each role against the original theme so swapped accents stay distinct.
    this.colors = new Map(scheme);
    const override = child(slide, "clrMapOvr") ?? child(layout, "clrMapOvr");
    const roles = override?.hasAttribute("bg1") ? override : child(override, "overrideClrMapping") ?? child(master, "clrMap");
    for (const {name, value} of roles?.attributes ?? []) {
      this.colors.set(name, scheme.get(value) ?? value);
    }
  }
  font(face: string, slot = "latin", script = "", fallback?: string) {
    let name = face;
    if (face.startsWith("+")) {
      const group = first(this.theme, face.startsWith("+mj") ? "majorFont" : "minorFont");
      const regional = script && Array.from(group?.children ?? []).find(el =>
        el.localName === "font" && el.getAttribute("script") === script)?.getAttribute("typeface");
      name = child(group, slot)?.getAttribute("typeface") || regional || "";
    }
    if (!name && fallback) return fallback;
    name ||= "Calibri";
    return this.fonts.get(name.toLowerCase()) ?? portableFont(name);
  }

  scheme(role:string, fallback:string) {
    const color = this.colors.get(role);
    return color && /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color) ? "#" + color.toUpperCase() : fallback;
  }

  surface(node: Element | undefined, fallback: string, ref?: Element): { fill: string; gradient?: Gradient } {
    const index = num(ref, "idx");
    let fill = child(node, "gradFill");
    if (index && !fill && !child(node,"solidFill") && !child(node,"noFill") && !child(node,"blipFill") && !child(node,"pattFill")) {
      fallback = this.paint(ref, fallback);
      const background = index > 1000;
      const list = child(this.styles, background ? "bgFillStyleLst" : "fillStyleLst");
      const style = list?.children[index - (background ? 1001 : 1)];
      if (style?.localName === "noFill") return { fill: transparent };
      if (style?.localName === "solidFill") return { fill: this.paint(style, fallback) };
      if (style?.localName === "gradFill") fill = style;
    }
    const list = child(fill, "gsLst");
    if (!list?.children.length) return { fill: this.paint(node, fallback) };
    const colors = Array.from(list.children, stop => {
      const offset = percentage(stop,"pos");
      return { offset: Math.max(0, Math.min(1, offset)), color: this.paint(stop, fallback) };
    }).sort((a,b) => a.offset-b.offset);
    const first = colors[0], last = colors[colors.length-1];
    const stops = colors.slice(first.offset === 0 ? 1 : 0, last.offset === 1 ? -1 : undefined);
    const line = child(fill, "lin");
    const angle = ((num(line, "ang") / 60000) % 360 + 360) % 360;
    const scaled = ["1","true"].includes(line?.getAttribute("scaled") ?? "");
    const path = child(fill, "path");
    const center = child(path, "fillToRect");
    const tile = child(fill, "tileRect");
    const kind = path ? "radial" : angle === 0 ? "horizontal" :
      angle === 90 ? "vertical" : angle === 45 && scaled ? "diagonal" : "linear";
    let ellipse: Gradient["ellipse"];
    if (path && (center || tile)) {
      const [l, t, r, b] = ["l", "t", "r", "b"].map(k => percentage(tile,k));
      const w = 1-l-r, h = 1-t-b;
      const x = l + w*percentage(center,"l",.5), y = t + h*percentage(center,"t",.5);
      if (w > 0 && h > 0 && (x !== .5 || y !== .5 || w !== 1 || h !== 1)) ellipse = [x,y,w/2,h/2];
    }
    return { fill: first.color, gradient: { ...(ellipse && { ellipse }), kind, color: last.color, ...(stops.length && { stops }),
      ...(kind === "linear" && { angle, scaled }) } };
  }

  effect(node: Element | undefined, scale: number, ref?: Element): Partial<ObjectStyle> | undefined {
    const theme = child(this.styles, "effectStyleLst")?.children[num(ref, "idx") - 1];
    const list = child(node, "effectLst") ?? child(theme, "effectLst");
    if (!list) return;
    const shadow = child(list, "outerShdw");
    const glow = child(list, "glow");
    const ink = shadow ?? glow;
    // DrawingML gives a blur radius. CSS filters take the standard deviation.
    const radius = shadow ? num(shadow, "blurRad") : num(glow ?? child(list, "blur"), "rad");
    const blur = Math.min(100, Math.max(0, radius * scale / 2));
    if (!ink) return child(list, "blur") ? { effect: "blur", blur } : undefined;
    const effectColor = this.paint(ink, this.paint(ref, "#000000"));
    if (!shadow) return { effect: "glow", effectColor, blur };
    const local = !["false", "0"].includes(shadow.getAttribute("rotWithShape") ?? "");
    const angle = num(shadow, "dir") * Math.PI / 10800000;
    const align = shadow.getAttribute("algn") ?? "b";
    const sx = percentage(shadow,"sx",1), sy = percentage(shadow,"sy",1);
    const kx = num(shadow,"kx")/60000, ky = num(shadow,"ky")/60000;
    const distance = num(shadow, "dist") * scale;
    const x = distance * Math.cos(angle), y = distance * Math.sin(angle);
    return { effect: "shadow", effectColor, blur,
      ...(local && { shadowRotate: true }),
      ...(sx !== 1 || sy !== 1 || kx || ky ? {
        shadowScaleX: sx*100, shadowScaleY: sy*100, shadowSkewX: kx, shadowSkewY: ky,
        shadowOriginX: align.endsWith("l") ? 0 : align === "ctr" ? 50 : align.endsWith("r") ? 100 : 50,
        shadowOriginY: align.startsWith("t") ? 0 : align.startsWith("b") ? 100 : 50,
      } : {}),
      shadowX: Math.abs(x) < 1e-9 ? 0 : x, shadowY: Math.abs(y) < 1e-9 ? 0 : y };
  }

  paint(node: Element | undefined, fallback: string) {
    if (!node || child(node,"noFill")) return node ? transparent : fallback;
    // Linked text may retain the underlying paragraph fill in its run.
    const link = child(node, "hlinkClick") && this.scheme("hlink","");
    if (link) return link;
    const color = (child(node,"solidFill") ?? node).firstElementChild;
    return color ? drawingColor(color,this.colors,fallback) : fallback;
  }
}
