import { child, first, num } from "./xml";
import { transparent, type Gradient } from "../style";

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function transformedColor(hex: string, color: Element) {
  if (!color.children.length) return "#" + hex.toUpperCase();
  let [r,g,b,alpha = 1] = hex.match(/../g)!.map(n => parseInt(n,16)/255);
  for (const transform of color.children) {
    const key = transform.localName;
    const raw = transform.getAttribute("val") ?? "";
    const amount = raw.endsWith("%") ? parseFloat(raw)/100 : num(transform,"val")/100000;
    if (!Number.isFinite(amount)) continue;
    if (key === "alpha") alpha = clamp(amount);
    else if (key === "alphaMod") alpha = clamp(alpha*amount);
    else if (key === "alphaOff") alpha = clamp(alpha+amount);
    else if (key === "shade" || key === "tint") {
      [r,g,b] = [r,g,b].map(channel => {
        const linear = channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4;
        const mixed = clamp(linear*amount + (key === "tint" ? 1-amount : 0));
        return mixed <= .0031308 ? 12.92*mixed : 1.055*mixed**(1/2.4)-.055;
      });
    } else if (["lumMod","lumOff","lum","satMod","satOff","sat"].includes(key)) {
      const max = Math.max(r,g,b), min = Math.min(r,g,b);
      const light = (max+min)/2;
      const saturation = max === min ? 0 : (max-min)/(2*Math.min(light,1-light));
      const luminance = key.startsWith("lum");
      const current = luminance ? light : saturation;
      const next = clamp(key.endsWith("Mod") ? current*amount : key.endsWith("Off") ? current+amount : amount);
      const center = luminance ? next : light;
      const spread = Math.min(center,1-center)*(luminance ? saturation : next);
      const k = max === min ? 0 : 2*spread/(max-min);
      [r,g,b] = [r,g,b].map(n => center+(n-light)*k);
    }
  }
  const channels = Math.round(alpha*255) === 255 ? [r,g,b] : [r,g,b,alpha];
  return "#" + channels.map(n => Math.round(clamp(n)*255).toString(16).padStart(2,"0")).join("").toUpperCase();
}

export class Palette {
  private colors: Map<string,string>;
  private styles?: Element;
  constructor(theme: Element, master: Element, readonly fonts = new Map<string, string>(), layout?: Element, slide?: Element) {
    this.styles = first(theme, "fmtScheme");
    const scheme = new Map<string,string>();
    for (const c of first(theme, "clrScheme")?.children ?? []) {
      const node = c.firstElementChild;
      const rgb = node?.getAttribute("lastClr") ?? node?.getAttribute("val");
      if (node && rgb && /^[0-9a-f]{6}$/i.test(rgb)) scheme.set(c.localName, transformedColor(rgb, node).slice(1));
    }
    // Resolve each role against the original theme so swapped accents stay distinct.
    this.colors = new Map(scheme);
    const override = child(slide, "clrMapOvr") ?? child(layout, "clrMapOvr");
    const roles = override?.hasAttribute("bg1") ? override : child(override, "overrideClrMapping") ?? child(master, "clrMap");
    for (const {name, value} of roles?.attributes ?? []) {
      this.colors.set(name, scheme.get(value) ?? value);
    }
  }
  scheme(role:string, fallback:string) {
    const color = this.colors.get(role);
    return color && /^[0-9a-f]{6}$/i.test(color) ? "#" + color.toUpperCase() : fallback;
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
      const pos = stop.getAttribute("pos") ?? "";
      const offset = pos.endsWith("%") ? parseFloat(pos)/100 : num(stop, "pos")/100000;
      return { offset: Math.max(0, Math.min(1, offset || 0)), color: this.paint(stop, fallback) };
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
      const [l, t, r, b] = ["l", "t", "r", "b"].map(k => num(tile, k) / 100000);
      const w = 1-l-r, h = 1-t-b;
      const x = l + w*num(center, "l", 50000)/100000, y = t + h*num(center, "t", 50000)/100000;
      if (w > 0 && h > 0 && (x !== .5 || y !== .5 || w !== 1 || h !== 1)) ellipse = [x,y,w/2,h/2];
    }
    return { fill: first.color, gradient: { ...(ellipse && { ellipse }), kind, color: last.color, ...(stops.length && { stops }),
      ...(kind === "linear" && { angle, scaled }) } };
  }

  paint(node: Element | undefined, fallback: string) {
    if (!node || child(node,"noFill")) return node ? transparent : fallback;
    // Linked text may retain the underlying paragraph fill in its run.
    const link = child(node, "hlinkClick") && this.colors.get("hlink");
    if (link && /^[0-9a-f]{6}$/i.test(link)) return "#" + link.toUpperCase();
    const color = (child(node,"solidFill") ?? node).firstElementChild;
    if (!color) return fallback;
    const value = color.getAttribute("lastClr") ?? color.getAttribute("val");
    if (!value) return fallback;
    const hex = value === "phClr" ? fallback.slice(1) : this.colors.get(value) ?? value;
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) return fallback;
    return transformedColor(hex, color);
  }
}
