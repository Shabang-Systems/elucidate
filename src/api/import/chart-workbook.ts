import { child, first, relationship, type Parts } from "./xml";

function column(letters: string) {
  let index = 0;
  for (const letter of letters.toUpperCase()) index = index * 26 + letter.charCodeAt(0) - 64;
  return index;
}

// Resolve a single row or column. Names, formulas and external workbooks
// never enter a spreadsheet evaluator.
function chartRange(formula: string) {
  const match = /^(?:'((?:[^']|'')+)'|([^'!]+))!\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/i.exec(formula);
  if (!match) return;
  const sheet = (match[1]?.replace(/''/g, "'") ?? match[2]).toLowerCase();
  const x = column(match[3]), y = Number(match[4]);
  const right = column(match[5] ?? match[3]), bottom = Number(match[6] ?? match[4]);
  if (right < x || bottom < y || y < 1 || right > 16384 || bottom > 1048576 || (x !== right && y !== bottom)) return;
  return { sheet, x, y, count: right - x + bottom - y + 1, horizontal: right !== x };
}

function cellText(entry: Element | undefined) {
  return Array.from(entry?.children ?? [], part =>
    part.localName === "t" ? part.textContent : part.localName === "r" ? child(part, "t")?.textContent : "").join("");
}

function sheetCells(sheet: Element, shared: string[]) {
  const values = new Map<number,string>();
  for (const cell of sheet.getElementsByTagNameNS("*","c")) {
    const address = /^([A-Z]{1,3})(\d+)$/i.exec(cell.getAttribute("r") ?? "");
    if (!address) continue;
    const type = cell.getAttribute("t");
    if (type === "e") continue;
    const raw = child(cell, "v")?.textContent;
    const value = type === "inlineStr" ? cellText(child(cell,"is")) : type === "s" && raw ? shared[Number(raw)] : raw;
    if (value) values.set(Number(address[2])*16384 + column(address[1]), value);
  }
  return values;
}

// Populate only absent caches on an import copy. Point indices include
// blank cells so category labels and build targets retain their alignment.
export async function chartWithWorkbook(chart: Element, book: Pick<Parts,"related" | "xml" | "relations">) {
  const path = await book.related("", "officeDocument") ?? "xl/workbook.xml";
  const workbook = await book.xml(path);
  const links = await book.relations(path, "worksheet");
  const sheets = new Map<string,string>();
  for (const sheet of workbook.getElementsByTagNameNS("*","sheet")) {
    const target = links.get(relationship(sheet,"id") ?? "");
    const name = sheet.getAttribute("name");
    if (name && target) sheets.set(name.toLowerCase(),target);
  }
  const dictionary = await book.related(path,"sharedStrings");
  const shared = dictionary ? Array.from((await book.xml(dictionary)).children, cellText) : [];
  const loaded = new Map<string,ReturnType<typeof sheetCells>>();
  const copy = chart.cloneNode(true) as Element;
  // Bound expansion when many chart ranges reuse a small worksheet.
  let remaining = 262144, characters = 16 * 1024 * 1024;
  for (const type of ["num","str"]) {
    for (const ref of copy.getElementsByTagNameNS("*",type+"Ref")) {
      if (first(ref,"pt")) continue;
      const span = chartRange(child(ref,"f")?.textContent?.trim() ?? "");
      if (!span || span.count > remaining) continue;
      const target = sheets.get(span.sheet);
      if (!target) continue;
      remaining -= span.count;
      if (!loaded.has(target)) loaded.set(target,sheetCells(await book.xml(target),shared));
      const values = loaded.get(target)!;
      const make = (tag: string) => ref.ownerDocument.createElementNS(ref.namespaceURI,tag);
      const cache = child(ref,type+"Cache") ?? make(type+"Cache");
      const count = child(cache,"ptCount") ?? make("ptCount");
      count.setAttribute("val", String(span.count));
      if (!child(cache,"ptCount")) cache.append(count);
      for (let idx = 0; idx < span.count; idx++) {
        const value = values.get(span.y*16384 + span.x + idx*(span.horizontal ? 1 : 16384));
        if (!value || (type === "num" && !Number.isFinite(Number(value)))) continue;
        if ((characters -= value.length) < 0) return chart;
        const point = make("pt"), v = make("v");
        point.setAttribute("idx", String(idx));
        v.textContent = value;
        point.append(v);
        cache.append(point);
      }
      if (!child(ref,type+"Cache")) ref.append(cache);
    }
  }
  return copy;
}
