import { savedStyle } from "../selection-style";
import { mirrorText } from "../transform";
import { Chart } from "./chart";
import { reflectedContent } from "../selection";
import { readGraphics, type Graphic } from "./graphics";
import { Table } from "./table";
import type { CellAddress } from "./table-grid";
import { placeholderChain } from "./placeholder";
import { artworkBox } from "./equation";
import { artworkStamp } from "../media/math-artwork";
import { pictureFrame, rotatedOffset, type Space } from "./placement";
import type { Layer } from "./deck";
import { Palette } from "./paint";
import { pictureLayer, type Pictures } from "./picture";
import { child, first, num, relationship, type Parts } from "./xml";
import { shapeLayers } from "./shapes";
import { textPositions, type TextPositions } from "./paragraphs";
import { shapeTextBox } from "./presets";
import { typeLayer } from "./text";

function drawingBox(matrix: DOMMatrix, x: number, y: number, w: number, h: number, rotation: number) {
  const center = matrix.transformPoint({x:x+w/2,y:y+h/2});
  const scale = Math.hypot(matrix.a,matrix.b);
  const width = Math.max(.001,w*scale), height = Math.max(.001,h*Math.hypot(matrix.c,matrix.d));
  const box = {x:center.x-width/2,y:center.y-height/2,width,height};
  const reflected = matrix.a * matrix.d < matrix.b * matrix.c;
  const angle = (reflected ? -rotation : rotation) + Math.atan2(matrix.b,matrix.a)*180/Math.PI;
  return { box, center, angle, scale, reflected };
}

export class Drawing {
  readonly cells = new Map<string, CellAddress>();
  readonly spaces = new Map<string, Space>();
  readonly textPositions = new Map<string, TextPositions>();
  readonly chartTargets = new Map<string, Chart["targets"]>();
  readonly diagramTargets = new Map<string, Map<string, Layer[]>>();
  readonly targetAngles = new Map<string, number>();
  readonly targets = new Map<string,Layer[]>();
  // Preserve the association for Morph even though the backing and label
  // can be edited separately once imported.
  readonly labels = new Map<string, string>();
  readonly identities = new Map<string, string>();
  constructor(private theme:Element, private master:Element, private layout:Element, readonly palette:Palette,
    private pictures:Pick<Pictures, "save"> & Partial<Pick<Pictures, "vectors">>, private links: Map<string,string>, private slide:number, private tableStyles?: Element,
    private inherited = false, private defaultTextStyle?: Element,
    private graphics?: Map<Element, Graphic>) {}

  // IDs and relationships belong to one XML part. Shared artwork can
  // match across slides but cannot claim a slide animation target.
  async inherit(part: string, source: Element, links: Map<string, string>, matrix: DOMMatrix, parts?: Parts) {
    const tree = first(source, "spTree");
    if (!tree) return [];
    const background = new Drawing(this.theme, this.master, this.layout, this.palette,
      this.pictures, links, this.slide, this.tableStyles, true, this.defaultTextStyle, parts && await readGraphics(source, links, parts));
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
      const graphic = this.graphics?.get(node);
      if (!graphic && !grid && !["sp","pic","grpSp","cxnSp"].includes(node.localName)) continue;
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
      const xfrm = grid || graphic ? child(node,"xfrm") : chain.map(n => child(child(n,"spPr") ?? child(n,"grpSpPr"),"xfrm")).find(Boolean);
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
      } else if (graphic || node.localName === "grpSp") {
        const base = child(xfrm,"chOff"), size = child(xfrm,"chExt");
        const group = crypto.randomUUID();
        const local = matrix.translate(x+w/2,y+h/2).rotate(rotation)
          .scale(flipped("flipH") ? -1 : 1,flipped("flipV") ? -1 : 1).translate(-w/2,-h/2)
          .scale(w/(num(size,"cx") || w || 1),h/(num(size,"cy") || h || 1)).translate(-num(base,"x"),-num(base,"y"));
        if (graphic && "chart" in graphic) {
          const palette = child(graphic.chart, "clrMapOvr")
            ? new Palette(this.theme, this.master, this.palette.fonts, this.layout, graphic.chart) : this.palette;
          const chart = new Chart(local, [...groups, group], palette);
          layers = chart.layers(graphic.chart, w, h, graphic.split);
          this.chartTargets.set(id, chart.targets);
          const name = meta.getAttribute("name") ?? "";
          const identity = name.startsWith("!!") ? name : first(meta,"creationId")?.getAttribute("id") ?? name;
          if (identity) for (const [layer, point] of chart.targets) {
            const role = point.role ?? (layer.content.kind === "text" ? "label" : "mark");
            this.identities.set(layer.id, [role,identity,point.series,point.category].join(":"));
          }
        } else if (graphic) {
          const diagram = graphic;
          // Cached shapes often all use ID 0. Keep their target map local
          // and let the enclosing frame own the slide animation.
          // Diagram text carries its own styles, independent of slide placeholders.
          const nested = new Drawing(this.theme, diagram.tree, diagram.tree, this.palette,
            this.pictures, diagram.links, this.slide);
          layers = await nested.layers(diagram.tree, local, [...groups,group]);
          for (const [source, ids] of diagram.aliases) {
            const members = ids.flatMap(key => nested.targets.get(key) ?? []);
            if (members.length) nested.targets.set(source, members);
          }
          this.diagramTargets.set(id, nested.targets);
          for (const [key, value] of nested.identities) this.identities.set(key, value);
          for (const [key, value] of nested.labels) this.labels.set(key, value);
        } else layers = await this.layers(node,local,[...groups,group]);
      } else {
        const shape = drawingBox(matrix, x, y, w, h, rotation);
        const {box, angle, scale, reflected} = shape;
        const textTransform = child(node,"txXfrm");
        const origin = child(textTransform,"off"), size = child(textTransform,"ext");
        const caption = origin && size ? drawingBox(matrix, num(origin,"x"), num(origin,"y"),
          num(size,"cx"), num(size,"cy"), num(textTransform,"rot")/60000) : shape;
        const fill = first(node,"blipFill");
        // The group's first axis is already represented by angle. A negative
        // determinant reverses its second axis and the child's local turn.
        const mirror: [boolean, boolean] = [flipped("flipH"), flipped("flipV") !== reflected];
        const properties = child(node, "spPr");
        const line = child(properties, "ln");
        const geometry = child(properties, "prstGeom");
        const plain = (!line || child(line, "noFill")) && !child(properties, "custGeom") &&
          (!geometry || geometry.getAttribute("prst") === "rect");
        const vectors = fill && plain
          ? await this.pictures.vectors?.(fill, box, this.links) : undefined;
        const image = fill && !vectors ? await pictureLayer(fill, box, this.links, this.pictures, mirror, scale) : undefined;
        const frame = image && (image.width !== box.width || image.height !== box.height) ? {
          x: (image.x + image.width / 2 - shape.center.x) / image.width,
          y: (image.y + image.height / 2 - shape.center.y) / image.height,
          width: box.width / image.width, height: box.height / image.height,
        } : undefined;
        if (image && frame) {
          const offset = pictureFrame(image, frame, image.content, angle);
          image.x = shape.center.x + offset.x - image.width / 2;
          image.y = shape.center.y + offset.y - image.height / 2;
        }
        // PowerPoint fits standalone bitmaps to the two nearest pixel edges.
        // Snap once in slide space so motion between poses stays continuous.
        if (image && plain && node.localName === "pic" && !groups.length && !angle && !frame &&
            !image.content.tile && !image.content.crop && image.width >= 1 && image.height >= 1) {
          const left = Math.round(image.x), top = Math.round(image.y);
          image.width = Math.round(image.x + image.width) - left;
          image.height = Math.round(image.y + image.height) - top;
          image.x = left;
          image.y = top;
        }
        const shapes = vectors ?? shapeLayers(node,image ?? box,this.palette,scale,image);
        const outline = geometry ?? child(properties, "custGeom");
        const area = caption === shape && outline && child(node, "txBody")
          ? shapeTextBox(outline, w, h, mirror) : undefined;
        const textBox = area ? {
          x: box.x + area.x * box.width, y: box.y + area.y * box.height,
          width: area.width * box.width, height: area.height * box.height,
        } : caption.box;
        const text = typeLayer(chain,textBox,this.palette,this.theme,scale,this.slide);
        const effect = this.palette.effect(properties, scale, child(child(node, "style"), "effectRef"));
        // A filled backing casts the shadow for its label. An unbacked
        // textbox casts it from the letters themselves.
        const textEffect = text && this.palette.effect(first(child(node, "txBody"), "rPr"), scale);
        const preview = text?.preview;
        if (preview) delete text.preview;
        if (text?.content.kind === "math" && text.style && node.parentElement?.localName === "Choice") {
          const fallback = child(node.parentElement.parentElement ?? undefined, "Fallback");
          const other = Array.from(fallback?.children ?? []).find(el => first(el,"cNvPr")?.getAttribute("id") === id);
          const image = child(child(other,"spPr"), "blipFill");
          const ref = this.links.get(relationship(first(image,"blip"), "embed") ?? "");
          const rect = first(image,"fillRect");
          const bounds = artworkBox(box, text, ["l","t","r","b"].map(k => num(rect,k)/100000));
          if (image && bounds && ref?.toLowerCase().endsWith(".png") && !child(image,"tile")) {
            try {
              const asset = await this.pictures.save(ref, image, preview && {
                ...preview, x: bounds.x * text.width, width: bounds.width * text.width,
                y: bounds.y * text.height, height: bounds.height * text.height,
              });
              text.content.artwork = { ...bounds, ...asset, stamp: artworkStamp(text.content.source, text.style.fill) };
            } catch {
              // A missing compatibility image cannot invalidate editable Office Math.
            }
          }
        }
        layers = [];
        const membership = shapes.length + Number(!!text) > 1 ? [...groups,crypto.randomUUID()] : groups;
        for (const [index, art] of [...shapes,text].entries()) {
          if (!art) continue;
          const key = crypto.randomUUID();
          if (art === shapes[0] && text?.content.kind === "text") this.labels.set(key, text.content.text);
          if (art === text && art.content.kind === "text") {
            const body = child(node, "txBody");
            const list = art.style?.typography?.bullet ?? "none";
            if (body && (art.content.text.includes("\n") || list !== "none" || first(body, "fld"))) {
              this.textPositions.set(key, textPositions(body, list !== "none"));
            }
          }
          const vectorLabel = vectors && art !== text && art.content.kind === "text";
          const { center, angle: turn } = art === text ? caption : shape;
          const labelOffset = (art === text || vectorLabel) && {
            x: art.x + art.width / 2 - center.x,
            y: art.y + art.height / 2 - center.y,
          };
          if (labelOffset && vectorLabel && mirror.some(Boolean)) {
            mirrorText(art, mirror);
            if (mirror[0]) labelOffset.x *= -1;
            if (mirror[1]) labelOffset.y *= -1;
            if (mirror[0] !== mirror[1] && art.rotation) art.rotation *= -1;
          }
          if (labelOffset && (turn || vectorLabel)) {
            const offset = rotatedOffset(labelOffset, turn);
            art.x = center.x + offset.x - art.width / 2;
            art.y = center.y + offset.y - art.height / 2;
          }
          if (off && ext) this.spaces.set(key, {
            ...(art.content.kind === "image" && frame && { pictureFrame: frame }),
            ...(art === text && labelOffset && (labelOffset.x || labelOffset.y) ? {labelOffset} : {}),
            x, y, width: w, height: h, rotation, axes: [matrix.a, matrix.b, matrix.c, matrix.d],
          });
          const content = vectors && art !== text ? reflectedContent(art.content, mirror) : reflected && (art.content.kind === "path" || art.content.kind === "circle")
            ? reflectedContent(art.content, [false, true]) : art.content;
          const layerEffect = art === text ? textEffect ?? (shapes.length ? undefined : effect) : effect;
          const style = layerEffect && { ...savedStyle(art), ...layerEffect };
          layers.push({...art, ...(style && { style }), content,id:key,groups:membership,rotation:turn + (vectorLabel ? art.rotation ?? 0 : 0)});
          const name = meta.getAttribute("name") ?? "";
          const identity = name.startsWith("!!") ? name : node.getAttribute("modelId") ?? first(meta,"creationId")?.getAttribute("id") ?? name;
          // Explicit Morph names span shape types. A separate label on
          // the same shape still needs a distinct identity from its backing.
          const role = identity.startsWith("!!") ? (shapes.length && art === text ? "label" : "") : art.content.kind;
          if (identity) this.identities.set(key, role + ":" + identity + (shapes.length > 1 && art !== text ? ":" + index : ""));
        }
      }
      const target = node.getAttribute("modelId") ?? id;
      const previous = node.hasAttribute("modelId") && this.targets.get(target);
      if (previous) previous.push(...layers);
      else this.targets.set(target, layers);
      if (layers.length > 1) this.targetAngles.set(target, rotation);
      items.push(...layers);
    }
    return items;
  }
}
