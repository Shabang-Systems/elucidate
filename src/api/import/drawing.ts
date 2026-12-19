import { reflectedContent } from "../selection";
import { Table } from "./table";
import type { CellAddress } from "./table-grid";
import { placeholderChain } from "./placeholder";
import { artworkBox, artworkStamp } from "../media/math-artwork";
import { rotatedOffset, type Space } from "./placement";
import type { Layer } from "./deck";
import type { Palette } from "./paint";
import { pictureLayer, type Pictures } from "./picture";
import { child, first, num, relationship } from "./xml";
import { shapeLayers } from "./shapes";
import { paragraphOffsets } from "./paragraphs";
import { typeLayer } from "./text";

export class Drawing {
  readonly cells = new Map<string, CellAddress>();
  readonly spaces = new Map<string, Space>();
  readonly paragraphOffsets = new Map<string, number[]>();
  readonly targets = new Map<string,Layer[]>();
  // Preserve the association for Morph even though the backing and label
  // can be edited separately once imported.
  readonly labels = new Map<string, string>();
  readonly identities = new Map<string, string>();
  constructor(private theme:Element, private master:Element, private layout:Element, readonly palette:Palette,
    private pictures:Pick<Pictures, "save">, private links: Map<string,string>, private slide:number, private tableStyles?: Element,
    private inherited = false, private defaultTextStyle?: Element) {}

  // IDs and relationships belong to one XML part. Shared artwork can
  // match across slides but cannot claim a slide animation target.
  async inherit(part: string, source: Element, links: Map<string, string>, matrix: DOMMatrix) {
    const tree = first(source, "spTree");
    if (!tree) return [];
    const background = new Drawing(this.theme, this.master, this.layout, this.palette,
      this.pictures, links, this.slide, this.tableStyles, true, this.defaultTextStyle);
    const layers = await background.layers(tree, matrix);
    for (const [i, layer] of layers.entries()) this.identities.set(layer.id, part + ":" + i);
    return layers;
  }

  async layers(tree: Element, matrix: DOMMatrix, groups: string[] = []): Promise<Layer[]> {
    const items:Layer[] = [];
    for (const node of tree.children) {
      if (node.localName === "AlternateContent") {
        const choice = child(node,"Choice") ?? child(node,"Fallback");
        if (choice) items.push(...await this.layers(choice,matrix,groups));
        continue;
      }
      const grid = node.localName === "graphicFrame" ? first(node, "tbl") : undefined;
      if (!grid && !["sp","pic","grpSp","cxnSp"].includes(node.localName)) continue;
      const meta = first(node,"cNvPr")!;
      if (["1","true"].includes(meta.getAttribute("hidden") ?? "")) {
        // A hidden group can still own click triggers for any of its children.
        for (const shape of node.getElementsByTagNameNS("*", "cNvPr")) {
          const id = shape.getAttribute("id");
          if (id) this.targets.set(id, []);
        }
        continue;
      }
      // Layout and master placeholders supply defaults to slide instances.
      if (this.inherited && node.localName !== "grpSp" && first(node,"ph")) continue;
      const id = meta.getAttribute("id")!;
      const chain = placeholderChain(node, this.layout, this.master);
      if (!first(node, "ph")) {
        const other = child(child(this.master, "txStyles"), "otherStyle");
        if (other) chain.push(other);
      }
      if (this.defaultTextStyle) chain.push(this.defaultTextStyle);
      const xfrm = grid ? child(node,"xfrm") : chain.map(n => child(child(n,"spPr") ?? child(n,"grpSpPr"),"xfrm")).find(Boolean);
      const off = child(xfrm,"off"), ext = child(xfrm,"ext");
      const x = num(off,"x"), y = num(off,"y"), w = num(ext,"cx"), h = num(ext,"cy");
      const rotation = num(xfrm,"rot")/60000;
      const flipped = (axis: string) => ["1", "true"].includes(xfrm?.getAttribute(axis) ?? "");
      let layers:Layer[];
      if (grid) {
        const local = matrix.translate(x+w/2, y+h/2).rotate(rotation).translate(-w/2,-h/2);
        const table = new Table(local, groups, this.palette);
        const props = child(grid, "tblPr");
        const styleID = child(props,"tableStyleId")?.textContent?.trim() || this.tableStyles?.getAttribute("def");
        const style = child(props,"tableStyle") ?? Array.from(this.tableStyles?.children ?? []).find(s => s.getAttribute("styleId") === styleID);
        layers = table.layers(grid, this.theme, style, this.slide, w, h);
        for (const layer of layers) {
          const cell = table.addresses.get(layer.id)!;
          this.cells.set(layer.id, cell);
          this.spaces.set(layer.id, { x, y, width:w, height:h, rotation, axes:[matrix.a,matrix.b,matrix.c,matrix.d] });
          const identity = first(meta,"creationId")?.getAttribute("id") ?? meta.getAttribute("name");
          if (identity) this.identities.set(layer.id, [identity,cell.row,cell.column,cell.part].join(":"));
        }
      } else if (node.localName === "grpSp") {
        const base = child(xfrm,"chOff"), size = child(xfrm,"chExt");
        const group = crypto.randomUUID();
        const local = matrix.translate(x+w/2,y+h/2).rotate(rotation)
          .scale(flipped("flipH") ? -1 : 1,flipped("flipV") ? -1 : 1).translate(-w/2,-h/2)
          .scale(w/(num(size,"cx") || w || 1),h/(num(size,"cy") || h || 1)).translate(-num(base,"x"),-num(base,"y"));
        layers = await this.layers(node,local,[...groups,group]);
      } else {
        const center = matrix.transformPoint({x:x+w/2,y:y+h/2});
        const scale = Math.hypot(matrix.a,matrix.b);
        const width = Math.max(.001,w*scale), height = Math.max(.001,h*Math.hypot(matrix.c,matrix.d));
        const box = {x:center.x-width/2,y:center.y-height/2,width,height};
        const reflected = matrix.a * matrix.d < matrix.b * matrix.c;
        const angle = (reflected ? -rotation : rotation) + Math.atan2(matrix.b,matrix.a)*180/Math.PI;
        const fill = first(node,"blipFill");
        // The group's first axis is already represented by angle. A negative
        // determinant reverses its second axis and the child's local turn.
        const mirror: [boolean, boolean] = [flipped("flipH"), flipped("flipV") !== reflected];
        const image = fill && await pictureLayer(fill, box, this.links, this.pictures, mirror, scale);
        const shapes = shapeLayers(node,image ?? box,this.palette,scale,image);
        const text = typeLayer(chain,box,this.palette,this.theme,scale,this.slide);
        const label = text?.label;
        if (label) delete text.label;
        if (text?.content.kind === "math" && text.style && node.parentElement?.localName === "Choice") {
          const fallback = child(node.parentElement.parentElement ?? undefined, "Fallback");
          const other = Array.from(fallback?.children ?? []).find(el => first(el,"cNvPr")?.getAttribute("id") === id);
          const image = child(child(other,"spPr"), "blipFill");
          const ref = this.links.get(relationship(first(image,"blip"), "embed") ?? "");
          const rect = first(image,"fillRect");
          const bounds = artworkBox(box, text, ["l","t","r","b"].map(k => num(rect,k)/100000));
          if (image && bounds && ref?.toLowerCase().endsWith(".png") && !child(image,"tile")) {
            try {
              const asset = await this.pictures.save(ref, image, label && {
                ...label, x: bounds.x * text.width, width: bounds.width * text.width,
                y: bounds.y * text.height, height: bounds.height * text.height,
              });
              text.content.artwork = { ...bounds, ...asset, stamp: artworkStamp(text.content.source, text.style.fill) };
            } catch {
              // A missing compatibility image cannot invalidate editable Office Math.
            }
          }
        }
        const labelOffset = text && {
          x: text.x + text.width / 2 - center.x,
          y: text.y + text.height / 2 - center.y,
        };
        if (text && labelOffset && angle) {
          const offset = rotatedOffset(labelOffset, angle);
          text.x = center.x + offset.x - text.width / 2;
          text.y = center.y + offset.y - text.height / 2;
        }
        layers = [];
        const membership = shapes.length + Number(!!text) > 1 ? [...groups,crypto.randomUUID()] : groups;
        for (const [index, art] of [...shapes,text].entries()) {
          if (!art) continue;
          const key = crypto.randomUUID();
          if (art === shapes[0] && text?.content.kind === "text") this.labels.set(key, text.content.text);
          if (art === text && art.content.kind === "text") {
            const body = child(node, "txBody");
            if (body && first(body, "br")) this.paragraphOffsets.set(key, paragraphOffsets(body));
          }
          if (off && ext) this.spaces.set(key, {
            ...(art === text && labelOffset && (labelOffset.x || labelOffset.y) ? {labelOffset} : {}),
            x, y, width: w, height: h, rotation, axes: [matrix.a, matrix.b, matrix.c, matrix.d],
          });
          const content = reflected && (art.content.kind === "path" || art.content.kind === "circle")
            ? reflectedContent(art.content, [false, true]) : art.content;
          layers.push({...art,content,id:key,groups:membership,rotation:angle});
          const name = meta.getAttribute("name") ?? "";
          const identity = name.startsWith("!!") ? name : first(meta,"creationId")?.getAttribute("id") ?? name;
          // Explicit Morph names span shape types. A separate label on
          // the same shape still needs a distinct identity from its backing.
          const role = identity.startsWith("!!") ? (shapes.length && art === text ? "label" : "") : art.content.kind;
          if (identity) this.identities.set(key, role + ":" + identity + (shapes.length > 1 && art !== text ? ":" + index : ""));
        }
      }
      this.targets.set(id,layers);
      items.push(...layers);
    }
    return items;
  }
}
