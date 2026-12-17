import { tableCells, type CellAddress } from "./table-grid";
import { child, first } from "./xml";
import { property, writeFill } from "./write-paint";
import { writeParagraphs } from "./write-paragraphs";
import type { Revision } from "./write-shape";

export type CellEdit = CellAddress & { change: Revision };
const borders = ["lnL","lnR","lnT","lnB","lnTlToBr","lnBlToTr"];

// A cell's text and backing have separate editor identities but share one
// DrawingML cell. Address by row and column even when earlier cells merged.
export function writeCells(shape: Element, edits: CellEdit[]) {
  const table = first(shape, "tbl");
  if (!table) return false;
  const cells = new Map<string, Element>();
  for (const { row, column, cell, edges } of tableCells(table)) {
    cells.set(row + "/" + column, cell);
    for (const edge of edges) if (edge.slot) cells.set(edge.row + "/" + edge.column, edge.slot);
  }
  for (const {row, column, part, change} of edits) {
    const cell = cells.get(row + "/" + column);
    if (!cell) return false;
    const props = property(cell,"tcPr",["txBody"]);
    if (part === "text") {
      const body = child(cell,"txBody");
      if (!body || change.text === undefined || !writeParagraphs(body,change.text,change.lettering)) return false;
      const type = change.lettering?.type;
      if (type && type.vertical !== change.lettering?.previous?.vertical) {
        props.setAttribute("anchor", { top:"t", middle:"ctr", bottom:"b" }[type.vertical]);
      }
    } else if (part === "fill") {
      if (change.fill) writeFill(props,change.fill,change.gradient);
    } else {
      const index = borders.indexOf(part);
      if (index < 0) return false;
      const line = property(props,part,borders.slice(0,index));
      if (change.stroke) writeFill(line,change.stroke);
      if (change.weight !== undefined) line.setAttribute("w",String(change.weight));
    }
  }
  return true;
}
