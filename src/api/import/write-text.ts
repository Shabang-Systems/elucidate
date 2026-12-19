import { scriptRanges } from "./script-font";
import { fontName } from "../media/document-fonts";
import { transparent, textTracking, type Typography } from "../style";
import { hasFormat } from "../text-format";
import { textParts } from "../text-runs";
import { child } from "./xml";
import { property, writeFill } from "./write-paint";

export type Lettering = { scale: number; type: Typography; fill: string; previous?: Typography; writeSpacing?: boolean; outline?: { color: string; width: number } };

// Preserve paragraph offsets in UTF-16, but never break an inserted
// supplementary character across two XML nodes.
export function runEnd(line: string, start: number, length: number) {
  const edge = Math.min(line.length, start + length);
  return edge > start && /[\uD800-\uDBFF]/.test(line[edge - 1]) && /[\uDC00-\uDFFF]/.test(line[edge])
    ? edge + 1 : edge;
}

// Split at the union of the original and edited run boundaries. Keep language,
// hyperlink and proofing properties on each piece of the original run.
export function writeLine(paragraph: Element, line: string, offset: number, format?: Lettering) {
  const runs = Array.from(paragraph.children).filter(n => n.localName === "r");
  if (child(paragraph, "fld") || child(paragraph, "br")) return false;
  if (!runs.length && line) {
    const run = property(paragraph, "r", ["pPr"]);
    property(run, "t", []);
    runs.push(run);
  }
  if (format && format.type.align !== format.previous?.align) {
    const align = { left: "l", center: "ctr", right: "r" };
    property(paragraph, "pPr", []).setAttribute("algn", align[format.type.align]);
  }
  const points = child(child(child(paragraph, "pPr"), "lnSpc"), "spcPts");
  if (format && points) {
    const { type, previous, scale } = format;
    if (type.lineHeight !== previous?.lineHeight || type.size !== previous.size) {
      points.setAttribute("val", String(Math.round(type.lineHeight * type.size / (12700 * scale))));
    }
  } else if (format && (format.writeSpacing || format.type.lineHeight !== format.previous?.lineHeight)) {
    const spacing = property(property(paragraph, "pPr", []), "lnSpc", []);
    property(spacing, "spcPct", []).setAttribute("val", String(Math.round(format.type.lineHeight * 100000 / 120)));
  }
  const hadSpacing = format?.previous?.runs?.some(run => run.letterSpacing !== undefined);
  let start = 0;
  for (const [index, run] of runs.entries()) {
    const text = child(run, "t");
    if (!text) return false;
    const end = index === runs.length - 1 ? line.length : runEnd(line, start, text.textContent?.length ?? 0);
    if (!format) text.textContent = line.slice(start, end);
    else {
      const { type, scale } = format;
      for (const part of textParts(type.runs, offset + start, offset + end)) {
        const piece = run.cloneNode(true) as Element;
        const casing = part.casing ?? type.casing;
        // DrawingML has no lowercase switch. Apply it after slicing so a
        // length-changing conversion cannot shift the following style run.
        const letters = line.slice(part.start - offset, part.end - offset);
        child(piece, "t")!.textContent = casing === "lowercase" ? letters.toLowerCase() : letters;
        const props = property(piece, "rPr", []);
        props.setAttribute("cap", casing === "uppercase" ? "all" : casing === "small-caps" ? "small" : "none");
        props.setAttribute("b", (part.bold ?? hasFormat(type, "bold")) ? "1" : "0");
        props.setAttribute("i", (part.italic ?? hasFormat(type, "italic")) ? "1" : "0");
        props.setAttribute("u", (part.underline ?? type.underline) ? "sng" : "none");
        props.setAttribute("strike", (part.strikethrough ?? type.strikethrough) ? "sngStrike" : "noStrike");
        props.setAttribute("kern", (part.kerning ?? type.kerning) === false ? "400000" : "0");
        props.setAttribute("sz", String(Math.round((part.size ?? type.size) / (127 * scale))));
        if (format.outline) {
          const line = property(props, "ln", []);
          const width = part.strokeWidth ?? format.outline.width;
          const color = part.stroke ?? format.outline.color;
          line.setAttribute("w", String(Math.round(width / scale)));
          writeFill(line, width ? color : transparent);
        }
        writeFill(props, part.fill ?? format.fill);
        const tracking = part.letterSpacing ?? textTracking(type);
        if (hadSpacing || part.letterSpacing !== undefined || tracking !== format.previous?.letterSpacing) {
          props.setAttribute("spc", String(Math.round(tracking / (127 * scale))));
        }
        if (part.font || type.font !== format.previous?.font || format.previous?.runs?.some(r => r.font)) {
          const before = ["ln", "solidFill", "noFill", "effectLst", "effectDag", "highlight", "uLnTx", "uLn", "uFillTx", "uFill"];
          const slots = new Set(scriptRanges(letters).map(range => range.slot));
          for (const slot of ["latin", "ea", "cs"] as const) {
            if (slots.has(slot)) property(props, slot, before).setAttribute("typeface", fontName(part.font ?? type.font));
            before.push(slot);
          }
        }
        run.before(piece);
      }
      run.remove();
    }
    start = end;
  }
  return true;
}
