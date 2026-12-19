import { accents, alphabets, enclosureMarks, operators } from "./equation";
import { equationLabel, equationLines } from "./equation-lines";
import { mathML } from "../../../vendor/mathjax/tex.js";
import { equation } from "../media/math";
import type { Box } from "../scene";
import { property, writeFill } from "./write-paint";
import { child } from "./xml";

const office = "http://schemas.openxmlformats.org/officeDocument/2006/math";
const args: Record<string, [string, ...string[]]> = {
  mfrac: ["f", "num", "den"],
  msub: ["sSub", "e", "sub"], msup: ["sSup", "e", "sup"], msubsup: ["sSubSup", "e", "sub", "sup"],
  mover: ["limUpp", "e", "lim"], munder: ["limLow", "e", "lim"],
};
type Format = { size: number; fill: string };
export type Formula = Format & { root: Element };

export function formula(source: string, box: Box, scale: number, fill: string): Formula | undefined {
  try {
    const { width, height } = equation(source);
    const em = 1000 * Math.min(box.width / width, box.height / height);
    const size = Math.min(400000, Math.max(100, Math.round(em / (127 * scale))));
    const root = new DOMParser().parseFromString(mathML(source), "application/xml").documentElement;
    if (root.localName === "math") return { root, size, fill };
  } catch {
    // Retain the normal rendered export for an unparseable formula.
  }
}

function mathNode(parent: Element, name: string, value?: string) {
  const node = parent.ownerDocument.createElementNS(office, "m:" + name);
  if (value !== undefined) node.setAttributeNS(office, "m:val", value);
  parent.append(node);
  return node;
}

function lettering(parent: Element, { size, fill }: Format, font = "Cambria Math") {
  const props = parent.ownerDocument.createElementNS("http://schemas.openxmlformats.org/drawingml/2006/main", "a:rPr");
  parent.append(props);
  props.setAttribute("sz", String(size));
  writeFill(props, fill);
  property(props, "latin", ["solidFill", "noFill"]).setAttribute("typeface", font);
  return props;
}

function token(parent: Element, element: Element, format: Format) {
  const run = mathNode(parent, "r");
  const variant = element.getAttribute("mathvariant") ?? "";
  const style = mathNode(run, "rPr");
  const alphabet = alphabets.find(([, , name]) => name === variant);
  if (element.localName === "mtext") mathNode(style, "nor");
  else if (alphabet) {
    mathNode(style, "scr", alphabet[0]);
    mathNode(style, "sty", alphabet[1]);
  } else if (variant.includes("bold")) mathNode(style, "sty", variant.includes("italic") ? "bi" : "b");
  else if (variant === "normal") mathNode(style, "sty", "p");
  // The DrawingML run properties follow the Office Math style.
  lettering(run, format);
  mathNode(run, "t").textContent = element.textContent;
}

// Office gives a large operator its own body. MathML places the operand
// immediately after the operator, sometimes with another operator in between.
function writeTerm(parent: Element, element: Element, format: Format): Element | undefined {
  const name = element.localName;
  const scripted = ["munder","mover","munderover","msub","msup","msubsup"].includes(name);
  const token = scripted ? element.children[0] : element;
  const symbol = token?.textContent;
  if (token?.localName !== "mo" || !symbol || !operators.has(symbol)) {
    expression(parent, element, format);
    return;
  }
  const lower = ["munder","munderover","msub","msubsup"].includes(name);
  const upper = ["mover","munderover","msup","msubsup"].includes(name);
  const op = mathNode(parent, "nary");
  const props = mathNode(op, "naryPr");
  mathNode(props, "chr", symbol);
  if (scripted) mathNode(props, "limLoc", name.startsWith("ms") ? "subSup" : "undOvr");
  mathNode(props, "subHide", lower ? "0" : "1");
  mathNode(props, "supHide", upper ? "0" : "1");
  lettering(mathNode(props, "ctrlPr"), format);
  const sub = mathNode(op, "sub"), sup = mathNode(op, "sup");
  if (lower) expression(sub, element.children[1], format);
  if (upper) expression(sup, element.children[lower ? 2 : 1], format);
  return mathNode(op, "e");
}

function expression(parent: Element, element: Element, format: Format) {
  const name = element.localName, children = Array.from(element.children);
  const color = element.getAttribute("mathcolor");
  if (color && /^#[0-9a-f]{6}$/i.test(color)) format = { ...format, fill: color };
  else if (color && CSS.supports("color", color)) {
    const paint = document.createElement("canvas").getContext("2d")!;
    paint.fillStyle = color;
    if (paint.fillStyle.startsWith("#")) format = { ...format, fill: paint.fillStyle };
  }
  if (["mi","mn","mo","mtext","ms"].includes(name)) return token(parent, element, format);
  if (name === "mspace") {
    const space = element.cloneNode(false) as Element;
    space.textContent = "\u2009";
    return token(parent, space, format);
  }
  if (name === "mtable") {
    const table = mathNode(parent, "m");
    for (const row of children) {
      const cells = mathNode(table, "mr");
      for (const cell of row.children) expression(mathNode(cells, "e"), cell, format);
    }
    return;
  }
  let division: { fence: Element; separators: Set<Element> } | undefined;
  if (name === "menclose") {
    const marks = new Set(element.getAttribute("notation")?.split(/\s+/));
    if (marks.has("box")) for (const side of ["top", "bottom", "left", "right"]) marks.add(side);
    const box = mathNode(parent, "borderBox");
    const props = mathNode(box, "borderBoxPr");
    for (const [flag, mark] of enclosureMarks) {
      if (marks.has(mark) !== flag.startsWith("hide")) mathNode(props, flag, "1");
    }
    lettering(mathNode(props, "ctrlPr"), format);
    parent = mathNode(box, "e");
  } else if (name === "mphantom" || name === "mpadded") {
    const phantom = mathNode(parent, "phant");
    const props = mathNode(phantom, "phantPr");
    const hidden = children.length === 1 && children[0].localName === "mphantom" && name === "mpadded";
    mathNode(props, "show", hidden || name === "mphantom" ? "0" : "1");
    if (element.getAttribute("width") === "0") mathNode(props, "zeroWid", "1");
    if (element.getAttribute("height") === "0") mathNode(props, "zeroAsc", "1");
    if (element.getAttribute("depth") === "0") mathNode(props, "zeroDesc", "1");
    lettering(mathNode(props, "ctrlPr"), format);
    parent = mathNode(phantom, "e");
    if (hidden) children.splice(0, 1, ...Array.from(children[0].children));
  } else if (name === "msqrt" || name === "mroot") {
    const root = mathNode(parent, "rad");
    const props = mathNode(root, "radPr");
    mathNode(props, "degHide", name === "msqrt" ? "1" : "0");
    lettering(mathNode(props, "ctrlPr"), format);
    const degree = mathNode(root, "deg");
    if (name === "mroot") expression(degree, children.pop()!, format);
    parent = mathNode(root, "e");
  } else if (name === "munderover") {
    const upper = mathNode(parent, "limUpp");
    const lower = mathNode(mathNode(upper, "e"), "limLow");
    expression(mathNode(lower, "e"), children[0], format);
    expression(mathNode(lower, "lim"), children[1], format);
    expression(mathNode(upper, "lim"), children[2], format);
    return;
  } else if (args[name]) {
    const mark = children[1];
    const symbol = mark?.localName === "mo" && mark.getAttribute("accent") !== "false" ? mark.textContent : null;
    const bar = (name === "mover" || name === "munder") && symbol === "―";
    const brace = (name === "mover" && symbol === "⏞") || (name === "munder" && symbol === "⏟");
    const accent = name === "mover" && accents.find(([spacing]) => spacing === symbol);
    const [tag, ...slots] = brace ? ["groupChr", "e"] : bar ? ["bar", "e"] : accent ? ["acc", "e"] : args[name];
    const node = mathNode(parent, tag);
    const props = mathNode(node, tag + "Pr");
    if (name === "mfrac" && /^0(?:pt|px|em|ex|%)?$/.test(element.getAttribute("linethickness") ?? "")) {
      mathNode(props, "type", "noBar");
    }
    if (accent) mathNode(props, "chr", accent[1]);
    if (brace) mathNode(props, "chr", symbol);
    if (bar || brace) mathNode(props, "pos", name === "mover" ? "top" : "bot");
    if (brace) mathNode(props, "vertJc", name === "mover" ? "bot" : "top");
    lettering(mathNode(props, "ctrlPr"), format);
    slots.forEach((slot, i) => expression(mathNode(node, slot), children[i], format));
    return;
  } else if (name === "mrow" && element.getAttribute("data-mjx-texclass") === "INNER") {
    const fence = mathNode(parent, "d");
    const props = mathNode(fence, "dPr");
    const open = children[0]?.getAttribute("data-mjx-texclass") === "OPEN" ? children.shift() : undefined;
    const close = children[children.length-1]?.getAttribute("data-mjx-texclass") === "CLOSE" ? children.pop() : undefined;
    mathNode(props, "begChr", open?.textContent ?? "");
    // MathJax surrounds each middle delimiter with two empty rows.
    // Office uses a single separator shared by all arguments.
    const breaks = children.filter((part, i) => part.localName === "mo" &&
      children[i-1]?.localName === "mrow" && children[i-1].getAttribute("data-mjx-texclass") === "CLOSE" &&
      children[i+1]?.localName === "mrow" && children[i+1].getAttribute("data-mjx-texclass") === "OPEN");
    const separator = breaks[0]?.textContent;
    if (separator != null && breaks.every(part => part.textContent === separator)) {
      mathNode(props, "sepChr", separator);
      division = { fence, separators: new Set(breaks) };
    }
    mathNode(props, "endChr", close?.textContent ?? "");
    lettering(mathNode(props, "ctrlPr"), format);
    parent = mathNode(fence, "e");
  }
  let slot: Element | undefined;
  for (const part of children) {
    if (division?.separators.has(part)) {
      parent = mathNode(division.fence, "e");
      slot = undefined;
    } else slot = writeTerm(slot ?? parent, part, format);
  }
}

export function writeEquation(body: Element, value: Formula) {
  const settings = property(body, "bodyPr", []);
  settings.setAttribute("anchor", "ctr");
  settings.setAttribute("wrap", "none");
  child(settings, "spAutoFit")?.remove();
  child(settings, "normAutofit")?.remove();
  property(settings, "noAutofit", []);
  for (const node of Array.from(body.children)) if (node.localName === "p") node.remove();
  const { lines, align } = equationLines(value.root);
  const labels = lines.map(parts => parts.map(equationLabel));
  const hasMath = labels.some(row => row.some(label => !label));
  for (const [i, parts] of lines.entries()) {
    const paragraph = body.ownerDocument.createElementNS("http://schemas.openxmlformats.org/drawingml/2006/main", "a:p");
    body.append(paragraph);
    property(paragraph, "pPr", []).setAttribute("algn", align);
    const mixed = hasMath && labels[i].some(Boolean);
    let math: Element | undefined, slot: Element | undefined;
    for (const [index, part] of parts.entries()) {
      const label = mixed && labels[i][index];
      if (label) {
        math = slot = undefined;
        const run = body.ownerDocument.createElementNS(paragraph.namespaceURI, "a:r");
        paragraph.append(run);
        const props = lettering(run, value, "Arial");
        if (label.bold) props.setAttribute("b", "1");
        property(run, "t", ["rPr"]).textContent = label.text;
        continue;
      }
      if (!math) {
        const wrapper = body.ownerDocument.createElementNS("http://schemas.microsoft.com/office/drawing/2010/main", "a14:m");
        paragraph.append(wrapper);
        math = mathNode(mixed ? wrapper : mathNode(wrapper, "oMathPara"), "oMath");
      }
      slot = writeTerm(slot ?? math, part, value);
    }
    property(paragraph, "endParaRPr", ["pPr", "m", "r"]).setAttribute("sz", String(value.size));
  }
}
