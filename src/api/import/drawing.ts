import { artworkBox, artworkStamp } from "../media/math-artwork";
import type { Space } from "./placement";
import type { Layer } from "./deck";
import type { Palette } from "./paint";
import type { Pictures } from "./picture";
import { child, first, num } from "./xml";
import { shapeLayer } from "./shapes";
import { typeLayer } from "./text";

export class Drawing {
  readonly spaces = new Map<string, Space>();
  readonly targets = new Map<string,Layer[]>();
  // Preserve the association for Morph even though the backing and label
  // can be edited separately once imported.
  readonly labels = new Map<string, string>();
  readonly identities = new Map<string, string>();
  constructor(private theme:Element, private master:Element, private layout:Element, private palette:Palette,
    private pictures:Pictures, private links: Map<string,string>, private slide:number) {}

  async layers(tree: Element, matrix: DOMMatrix, groups: string[] = []): Promise<Layer[]> {
    const items:Layer[] = [];
    for (const node of tree.children) {
      if (node.localName === "AlternateContent") {
        const choice = child(node,"Choice") ?? child(node,"Fallback");
        if (choice) items.push(...await this.layers(choice,matrix,groups));
        continue;
      }
      if (!["sp","pic","grpSp","cxnSp"].includes(node.localName)) continue;
      const meta = first(node,"cNvPr")!;
      if (num(meta,"hidden")) continue;
      const id = meta.getAttribute("id")!;
      const ph = first(node,"ph");
      const chain = [node];
      const role = ph?.getAttribute("type");
      if (ph) {
        for (const part of [this.layout,this.master]) {
          const shapes = Array.from(part.getElementsByTagNameNS("*","sp"));
          const match = shapes.find(n => first(n,"ph")?.getAttribute("type") === role && role)
            ?? shapes.find(n => first(n,"ph") && num(first(n,"ph"),"idx") === num(ph,"idx"));
          if (match) chain.push(match);
        }
        chain.push(first(this.master,role?.toLowerCase().includes("title") ? "titleStyle" : "bodyStyle")!);
      }
      const xfrm = chain.map(n => child(child(n,"spPr") ?? child(n,"grpSpPr"),"xfrm")).find(Boolean);
      const off = child(xfrm,"off"), ext = child(xfrm,"ext");
      const x = num(off,"x"), y = num(off,"y"), w = num(ext,"cx"), h = num(ext,"cy");
      const rotation = num(xfrm,"rot")/60000;
      let layers:Layer[];
      if (node.localName === "grpSp") {
        const base = child(xfrm,"chOff"), size = child(xfrm,"chExt");
        const group = crypto.randomUUID();
        const local = matrix.translate(x+w/2,y+h/2).rotate(rotation)
          .scale(num(xfrm,"flipH") ? -1 : 1,num(xfrm,"flipV") ? -1 : 1).translate(-w/2,-h/2)
          .scale(w/(num(size,"cx") || w || 1),h/(num(size,"cy") || h || 1)).translate(-num(base,"x"),-num(base,"y"));
        layers = await this.layers(node,local,[...groups,group]);
      } else {
        const center = matrix.transformPoint({x:x+w/2,y:y+h/2});
        const scale = Math.hypot(matrix.a,matrix.b);
        const width = Math.max(.001,w*scale), height = Math.max(.001,h*Math.hypot(matrix.c,matrix.d));
        const box = {x:center.x-width/2,y:center.y-height/2,width,height};
        const angle = rotation + Math.atan2(matrix.b,matrix.a)*180/Math.PI;
        const fill = first(node,"blipFill");
        const path = this.links.get(first(fill,"blip")?.getAttribute("r:embed") ?? "");
        const shape = fill && path ? { ...box, opacity: num(first(fill,"alphaModFix"),"amt",100000)/100000, content:{kind:"image" as const,src:await this.pictures.save(path,fill)} }
          : shapeLayer(node,box,this.palette,scale);
        const text = typeLayer(chain,box,this.palette,this.theme,scale,this.slide);
        const label = text?.label;
        if (label) delete text.label;
        if (text?.content.kind === "math" && text.style && node.parentElement?.localName === "Choice") {
          const fallback = child(node.parentElement.parentElement ?? undefined, "Fallback");
          const other = Array.from(fallback?.children ?? []).find(el => first(el,"cNvPr")?.getAttribute("id") === id);
          const image = child(child(other,"spPr"), "blipFill");
          const ref = this.links.get(first(image,"blip")?.getAttribute("r:embed") ?? "");
          const rect = first(image,"fillRect");
          const bounds = artworkBox(box, text, ["l","t","r","b"].map(k => num(rect,k)/100000));
          if (image && bounds && ref?.toLowerCase().endsWith(".png") && !child(image,"tile")) {
            try {
              const src = await this.pictures.save(ref, image, label && {
                ...label, x: bounds.x * text.width, width: bounds.width * text.width,
                y: bounds.y * text.height, height: bounds.height * text.height, lineHeight: text.height,
              });
              text.content.artwork = { ...bounds, src, stamp: artworkStamp(text.content.source, text.style.fill) };
            } catch {
              // A missing compatibility image cannot invalidate editable Office Math.
            }
          }
        }
        layers = [];
        const membership = shape && text ? [...groups,crypto.randomUUID()] : groups;
        for (const art of [shape,text]) {
          if (!art) continue;
          const key = crypto.randomUUID();
          if (art === shape && text?.content.kind === "text") this.labels.set(key, text.content.text);
          if (off && ext) this.spaces.set(key, {
            x, y, width: w, height: h, rotation, axes: [matrix.a, matrix.b, matrix.c, matrix.d],
          });
          layers.push({...art,id:key,groups:membership,rotation:angle});
          const name = meta.getAttribute("name") ?? "";
          const identity = name.startsWith("!!") ? name : first(meta,"creationId")?.getAttribute("id") ?? name;
          // Explicit Morph names span shape types. A separate label on
          // the same shape still needs a distinct identity from its backing.
          const role = identity.startsWith("!!") ? (shape && art === text ? "label" : "") : art.content.kind;
          if (identity) this.identities.set(key, role + ":" + identity);
        }
      }
      this.targets.set(id,layers);
      items.push(...layers);
    }
    return items;
  }
}
