import { child, first, num } from "./xml";
import { transparent } from "../style";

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
  paint(node: Element | undefined, fallback: string) {
    if (!node || child(node,"noFill")) return node ? transparent : fallback;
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
