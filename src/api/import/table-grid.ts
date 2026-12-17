import { child, num } from "./xml";

type Slot = { row: number; column: number; part: string };
export type CellAddress = Slot & { opposite?: Slot };

export function enabled(node: Element | undefined, key: string) {
  const value = node?.getAttribute(key);
  return value === "1" || value === "true";
}

function boundaries(items: Element[], field: string) {
  const values = [0];
  for (const item of items) values.push(values[values.length - 1] + Math.max(0, num(item, field)));
  return values;
}

// A merged cell still occupies one XML slot per grid square. Keep the
// original indices for writeback while drawing only its leading cell.
export function* tableCells(table: Element) {
  const columns = Array.from(child(table, "tblGrid")?.children ?? []).filter(el => el.localName === "gridCol");
  const rows = Array.from(table.children).filter(el => el.localName === "tr");
  const xs = boundaries(columns, "w"), ys = boundaries(rows, "h");
  const rtl = enabled(child(table, "tblPr"), "rtl");
  const width = xs[columns.length], height = ys[rows.length];
  if (!width || !height) return;
  const slots = rows.map(tr => Array.from(tr.children).filter(el => el.localName === "tc"));
  for (const [row, cells] of slots.entries()) {
    for (const [column, cell] of cells.entries()) {
      if (column >= columns.length || enabled(cell, "hMerge") || enabled(cell, "vMerge")) continue;
      const end = Math.min(columns.length, column + Math.max(1, Math.trunc(num(cell, "gridSpan", 1))));
      const bottom = Math.min(rows.length, row + Math.max(1, Math.trunc(num(cell, "rowSpan", 1))));
      const left = rtl ? width - xs[end] : xs[column], right = rtl ? width - xs[column] : xs[end];
      if (right <= left || ys[bottom] <= ys[row]) continue;
      // Segment merged perimeters at grid intersections. Adjacent cells own
      // the same rendered stroke even if one spans several columns or rows.
      const edges = [];
      for (let c = column; c < end; c++) {
        const x = (rtl ? width - xs[c+1] : xs[c]) / width;
        const length = (xs[c+1] - xs[c]) / width;
        edges.push({ row, column:c, x, y:ys[row]/height, length, part:"lnT" as const, slot:slots[row][c] },
          { row:bottom-1, column:c, x, y:ys[bottom]/height, length, part:"lnB" as const, slot:slots[bottom-1][c] });
      }
      const l = rtl ? end-1 : column, r = rtl ? column : end-1;
      for (let i = row; i < bottom; i++) {
        const y = ys[i]/height, length = (ys[i+1]-ys[i])/height;
        edges.push({ row:i, column:l, x:left/width, y, length, part:"lnL" as const, slot:slots[i][l] },
          { row:i, column:r, x:right/width, y, length, part:"lnR" as const, slot:slots[i][r] });
      }
      yield { cell, row, column, edges, lastRow: bottom === rows.length, lastCol: end === columns.length,
        x: left / width, y: ys[row] / height, width: (right-left) / width, height: (ys[bottom]-ys[row]) / height };
    }
  }
}
