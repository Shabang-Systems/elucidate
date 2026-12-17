import { child, first, num } from "./xml";
import { transparent, type Gradient } from "../style";

export class Palette {
  private colors = new Map<string,string>();
  constructor(theme: Element, master: Element) {
    for (const c of first(theme, "clrScheme")?.children ?? []) {
      const node = c.firstElementChild;
      const rgb = node?.getAttribute("lastClr") ?? node?.getAttribute("val");
      if (rgb) this.colors.set(c.localName, rgb);
    }
    for (const {name, value} of first(master, "clrMap")?.attributes ?? []) {
      this.colors.set(name, this.colors.get(value) ?? value);
    }
  }
  surface(node: Element | undefined, fallback: string): { fill: string; gradient?: Gradient } {
    const fill = child(node, "gradFill");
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
    const kind = child(fill, "path") ? "radial" : angle === 0 ? "horizontal" :
      angle === 90 ? "vertical" : angle === 45 && scaled ? "diagonal" : "linear";
    return { fill: first.color, gradient: { kind, color: last.color, ...(stops.length && { stops }),
      ...(kind === "linear" && { angle, scaled }) } };
  }

  paint(node: Element | undefined, fallback: string) {
    if (!node || child(node,"noFill")) return node ? transparent : fallback;
    // Linked text may retain the underlying paragraph fill in its run.
    const link = child(node, "hlinkClick") && this.colors.get("hlink");
    if (link && /^[0-9a-f]{6}$/i.test(link)) return "#" + link.toUpperCase();
    const color = (child(node,"solidFill") ?? node).firstElementChild;
    const value = color?.getAttribute("val");
    if (!value || !color) return fallback;
    const hex = this.colors.get(value) ?? value;
    if (!/^[0-9a-f]{6}$/i.test(hex)) return fallback;
    const mod = num(child(color,"lumMod"),"val",100000)/100000;
    const off = num(child(color,"lumOff"),"val")/100000;
    const rgb = hex.match(/../g)!.map(n => parseInt(n,16)/255);
    const light = (Math.max(...rgb)+Math.min(...rgb))/2;
    const next = Math.max(0,Math.min(1,light*mod+off));
    const k = Math.min(next,1-next)/Math.max(.00001,Math.min(light,1-light));
    const alpha = Math.round(Math.min(1, Math.max(0, num(child(color, "alpha"), "val", 100000) / 100000)) * 255);
    const opacity = alpha === 255 ? "" : alpha.toString(16).padStart(2, "0").toUpperCase();
    return "#" + rgb.map(n => Math.round((next+(n-light)*k)*255).toString(16).padStart(2,"0")).join("").toUpperCase() + opacity;
  }
}
