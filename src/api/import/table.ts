import type { Layer } from "./deck";
import type { Artwork } from "../media/pdf";
import type { Palette } from "./paint";
import { defaultCircle, defaultPath, transparent } from "../style";
import { typeLayer } from "./text";
import { enabled, tableCells, type CellAddress } from "./table-grid";
import { child, num } from "./xml";

const sides = { lnL: "left", lnR: "right", lnT: "top", lnB: "bottom" } as const;

export class Table {
  readonly addresses = new Map<string, CellAddress>();
  private readonly edges = new Map<string, Layer>();
  private readonly items: Layer[] = [];
  private readonly groups: string[];
  private readonly scale: number;
  private readonly angle: number;
  constructor(private matrix: DOMMatrix, groups: string[], private palette: Palette) {
    this.groups = [...groups, crypto.randomUUID()];
    this.scale = Math.hypot(matrix.a, matrix.b);
    this.angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
  }

  private add(art: Artwork, address: CellAddress, edge?: string) {
    const id = crypto.randomUUID();
    const center = this.matrix.transformPoint({ x: (art.x + art.width/2) / this.scale, y: (art.y + art.height/2) / this.scale });
    const layer = { ...art, id, x: center.x - art.width/2, y: center.y - art.height/2, rotation: this.angle, groups: this.groups };
    if (edge) {
      const prior = this.edges.get(edge);
      if (prior) {
        const previous = this.addresses.get(prior.id)!;
        if (prior.style!.strokeWidth >= art.style!.strokeWidth) {
          previous.opposite = address;
          return;
        }
        address.opposite = previous;
        this.addresses.delete(prior.id);
      }
      this.edges.set(edge, layer);
    } else this.items.push(layer);
    this.addresses.set(id, address);
  }

  layers(table: Element, theme: Element, style: Element | undefined, slide: number, width: number, height: number) {
    const props = child(table, "tblPr");
    const w = width * this.scale, h = height * Math.hypot(this.matrix.c, this.matrix.d);
    for (const { cell, row, column, lastRow, lastCol, edges, ...fraction } of tableCells(table)) {
      const box = { x: fraction.x*w, y: fraction.y*h, width: fraction.width*w, height: fraction.height*h };
      const cellProps = child(cell, "tcPr");
      const regions = [row === 0 && "firstRow", lastRow && "lastRow", column === 0 && "firstCol", lastCol && "lastCol"]
        .filter((key): key is string => !!key && enabled(props, key));
      if (enabled(props, "bandRow")) regions.push((row + Number(enabled(props, "firstRow"))) % 2 ? "band2H" : "band1H");
      if (enabled(props, "bandCol")) regions.push((column + Number(enabled(props, "firstCol"))) % 2 ? "band2V" : "band1V");
      const formats = regions.concat("wholeTbl").map(key => child(style, key));
      const fills = [cellProps, ...formats.map(f => child(child(f,"tcStyle"),"fill"))];
      const fill = fills.find(f => child(f,"solidFill") || child(f,"gradFill") || child(f,"noFill"));
      this.add({ ...box, content:{kind:"rectangle"}, style:{...defaultCircle, ...this.palette.surface(fill, transparent)} },
        { row, column, part:"fill" });

      const text = typeLayer([cell], box, this.palette, theme, this.scale, slide, formats.map(f => child(f,"tcTxStyle")));
      if (text) this.add(text, { row, column, part:"text" });

      const lines = formats.map(f => child(child(f,"tcStyle"),"tcBdr"));
      for (const edge of edges) {
        const { part, slot } = edge;
        const side = sides[part];
        const vertical = part === "lnL" || part === "lnR";
        const x = edge.x*w, y = edge.y*h;
        const outside = vertical ? x < .001 || x >= w-.001 : y < .001 || y >= h-.001;
        const line = child(child(slot,"tcPr"),part) ?? child(cellProps,part) ?? lines.map(l => child(child(l, outside ? side : vertical ? "insideV" : "insideH"),"ln")).find(Boolean);
        const stroke = this.palette.paint(line,transparent);
        const strokeWidth = Math.min(100,num(line,"w",12700)*this.scale);
        if (stroke === transparent || strokeWidth <= 0) continue;
        const length = edge.length * (vertical ? h : w);
        this.add({ x, y, width: vertical ? .001 : length, height: vertical ? length : .001,
          content:{kind:"path", tool:"line", closed:false, nodes:[{x:0,y:0},{x:vertical?0:1,y:vertical?1:0}]},
          style:{...defaultPath, stroke, strokeWidth, startCap:"flat", endCap:"flat"} },
          { row:edge.row, column:edge.column, part }, [vertical,x.toFixed(4),y.toFixed(4),length.toFixed(4)].join("/"));
      }
    }
    return [...this.items, ...this.edges.values()];
  }
}
