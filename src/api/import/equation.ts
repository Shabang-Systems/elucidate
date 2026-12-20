import type { Box } from "../scene";
import type { Palette } from "./paint";
import { child } from "./xml";

const math = "http://schemas.openxmlformats.org/officeDocument/2006/math";
// The same symbols identify Office operators and MathML operator tokens.
export const operators = new Map([
  ["∑", "\\sum"], ["∏", "\\prod"], ["∐", "\\coprod"],
  ["∫", "\\int"], ["∬", "\\iint"], ["∭", "\\iiint"], ["∮", "\\oint"],
  ["⋃", "\\bigcup"], ["⋂", "\\bigcap"], ["⋁", "\\bigvee"], ["⋀", "\\bigwedge"],
  ["⨁", "\\bigoplus"], ["⨂", "\\bigotimes"], ["⨀", "\\bigodot"], ["⨄", "\\biguplus"],
]);

// Office hides individual sides and enables individual strikes. MathML
// lists the visible marks instead, in any order.
export const enclosureMarks = [
  ["hideTop", "top"], ["hideBot", "bottom"], ["hideLeft", "left"], ["hideRight", "right"],
  ["strikeH", "horizontalstrike"], ["strikeV", "verticalstrike"],
  ["strikeBLTR", "updiagonalstrike"], ["strikeTLBR", "downdiagonalstrike"],
] as const;

// MathML uses spacing marks where Office Math uses combining characters.
export const accents = [
  ["^", "\u0302", "hat"], ["~", "\u0303", "tilde"], ["→", "\u20d7", "vec"],
  ["˙", "\u0307", "dot"], ["¨", "\u0308", "ddot"], ["\u20db", "\u20db", "dddot"],
  ["\u20dc", "\u20dc", "ddddot"], ["¯", "\u0305", "bar"], ["ˇ", "\u030c", "check"],
  ["˘", "\u0306", "breve"], ["´", "\u0301", "acute"], ["`", "\u0300", "grave"],
] as const;

// Office stores the alphabet separately from the weight and slant.
export const alphabets = [
  ["double-struck", "p", "double-struck", "mathbb"],
  ["monospace", "p", "monospace", "mathtt"],
  ["script", "p", "script", "mathscr"],
  ["script", "b", "bold-script", "mathbfscr"],
  ["fraktur", "p", "fraktur", "mathfrak"],
  ["fraktur", "b", "bold-fraktur", "mathbffrak"],
  ["sans-serif", "p", "sans-serif", "mathsf"],
  ["sans-serif", "b", "bold-sans-serif", "mathbfsf"],
  ["sans-serif", "i", "sans-serif-italic", "mathsfit"],
  ["sans-serif", "bi", "sans-serif-bold-italic", "mathbfsfit"],
] as const;

const escaped: Record<string, string> = {
  "\\": "\\backslash{}", "^": "\\hat{}", "~": "\\sim{}", "−": "-",
};

function literal(text: string) {
  return text.replace(/[\\{}&%#$_^~−]/g, c => escaped[c] ?? "\\" + c);
}

// TeX accepts only delimiter tokens after left, middle and right.
// A space terminates a named delimiter before a following variable.
const fences = new Map([
  ["⟨", "langle"], ["⟩", "rangle"], ["〈", "langle"], ["〉", "rangle"],
  ["⌈", "lceil"], ["⌉", "rceil"], ["⌊", "lfloor"], ["⌋", "rfloor"],
  ["‖", "Vert"], ["∥", "Vert"], ["∣", "vert"], ["\\", "backslash"],
  ["↑", "uparrow"], ["↓", "downarrow"], ["↕", "updownarrow"],
  ["⇑", "Uparrow"], ["⇓", "Downarrow"], ["⇕", "Updownarrow"],
  ["⟮", "lgroup"], ["⟯", "rgroup"], ["⎰", "lmoustache"], ["⎱", "rmoustache"],
]);

function delimiter(symbol: string, position: string, grow: boolean) {
  if (!grow) return literal(symbol);
  const command = fences.get(symbol);
  return position + (command ? "\\" + command + " " : literal(symbol) || ".");
}

function value(node: Element | undefined, fallback = "") {
  return node?.getAttributeNS(math, "val") ?? node?.getAttribute("m:val") ?? fallback;
}

// Office Math stores nested expressions as arguments, including matrix cells.
export function latex(node?: Element, paint?: { palette: Palette; fill: string }): string {
  if (!node || node.localName.endsWith("Pr")) return "";
  const read = (part: Element | undefined) => latex(part, paint);
  const arg = (name: string) => read(child(node, name));
  const props = child(node, node.localName + "Pr");
  const enabled = (name: string, fallback = false) => {
    const flag = child(props, name);
    return flag ? ["1", "true", "on"].includes(value(flag, "1")) : fallback;
  };
  const colored = (text: string, style = child(child(props, "ctrlPr"), "rPr")) => {
    const color = paint?.palette.paint(style, paint.fill);
    return color && color !== paint?.fill && color.length === 7 ? "{\\color{" + color + "}" + text + "}" : text;
  };
  switch (node.localName) {
    case "t": return literal(node.textContent ?? "");
    case "r": {
      let text = arg("t");
      if (!text) return "";
      const drawing = Array.from(node.children).find(c => c.localName === "rPr" && c.namespaceURI !== math);
      if (node.namespaceURI !== math) {
        const bold = drawing?.getAttribute("b") === "1";
        text = bold && /^[\w :.,-]+$/.test(text) ? "\\mathbfsf{" + text.replace(/ /g, "~") + "}"
          : (bold ? "\\textbf{" : "\\textsf{") + text + "}";
      } else {
        const style = value(child(props, "sty"));
        const script = value(child(props, "scr"));
        const alphabet = alphabets.find(([family, weight]) => family === script && weight === style)
          ?? alphabets.find(([family]) => family === script);
        if (child(props, "nor")) text = "\\text{" + text + "}";
        else if (alphabet) text = "\\" + alphabet[3] + "{" + text + "}";
        else if (style === "p" && /[a-zA-Z]/.test(text)) text = "\\mathrm{" + text + "}";
        else if (style === "b" || style === "bi") text = (style === "b" ? "\\mathbf{" : "\\mathbfit{") + text + "}";
      }
      return colored(text, drawing);
    }
    case "borderBox": {
      const base = arg("e");
      const marks = enclosureMarks.filter(([flag]) => enabled(flag) !== flag.startsWith("hide"))
        .map(([,mark]) => mark);
      if (!marks.length) return base;
      const notation = marks.join(" ");
      const command = notation === "top bottom left right" ? "boxed"
        : notation === "updiagonalstrike" ? "cancel"
        : notation === "downdiagonalstrike" ? "bcancel"
        : notation === "updiagonalstrike downdiagonalstrike" ? "xcancel"
        : "enclose{" + notation + "}";
      return colored("\\" + command + "{" + base + "}");
    }
    case "phant": {
      const top = enabled("zeroAsc"), bottom = enabled("zeroDesc");
      const narrow = enabled("zeroWid");
      let base = arg("e");
      if (!enabled("show", true)) {
        if (top && bottom) return narrow ? "" : "\\hphantom{" + base + "}";
        base = (narrow ? "\\vphantom{" : "\\phantom{") + base + "}";
      } else if (narrow) base = "\\rlap{" + base + "}";
      if (!top && !bottom) return base;
      const side = top && bottom ? "" : top ? "[t]" : "[b]";
      return "\\smash" + side + "{" + base + "}";
    }
    case "groupChr": {
      const mark = value(child(props, "chr"), "⏟");
      const top = value(child(props, "pos")) === "top";
      const base = arg("e");
      if (!mark) return base;
      if (top && mark === "⏞") return colored("\\overbrace{" + base + "}");
      if (!top && mark === "⏟") return colored("\\underbrace{" + base + "}");
      return colored((top ? "\\overset{" : "\\underset{") + literal(mark) + "}{" + base + "}");
    }
    case "bar":
    case "acc": {
      const mark = value(child(props, "chr"), "^");
      const base = arg("e");
      const command = node.localName === "bar" ? (value(child(props, "pos")) === "top" ? "overline" : "underline")
        : accents.find(([spacing, combining]) => mark === spacing || mark === combining)?.[2];
      if (!command) return "\\overset{" + literal(mark) + "}{" + base + "}";
      const ink = child(node, "e")?.textContent?.trim() || base;
      const wide = (command === "hat" || command === "tilde") && Array.from(ink).length > 1;
      const term = "\\" + (wide ? "wide" : "") + command + "{" + base + "}";
      return colored(term);
    }
    case "nary": {
      const symbol = value(child(props, "chr"), "∫");
      const placement = value(child(props, "limLoc"));
      const limits = placement === "undOvr" ? "\\limits" : placement === "subSup" ? "\\nolimits" : "";
      const lower = enabled("subHide") ? "" : arg("sub"), upper = enabled("supHide") ? "" : arg("sup");
      const op = operators.get(symbol) ?? "\\mathop{" + literal(symbol) + "}";
      const head = op + limits + (lower ? "_{" + lower + "}" : "") + (upper ? "^{" + upper + "}" : "");
      return colored(head) + " " + arg("e");
    }
    case "limLow": return "\\underset{" + arg("lim") + "}{" + arg("e") + "}";
    case "limUpp": return "\\overset{" + arg("lim") + "}{" + arg("e") + "}";
    case "sSub": return "{"+arg("e")+"}_{"+arg("sub")+"}";
    case "sSup": return "{"+arg("e")+"}^{"+arg("sup")+"}";
    case "sSubSup": return "{"+arg("e")+"}_{"+arg("sub")+"}^{"+arg("sup")+"}";
    case "sPre": {
      const sub = arg("sub"), sup = arg("sup");
      return "{}" + (sub ? "_{" + sub + "}" : "") + (sup ? "^{" + sup + "}" : "") + "{" + arg("e") + "}";
    }
    case "f": {
      const num = arg("num"), den = arg("den");
      switch (value(child(props, "type"))) {
        case "noBar": return "\\genfrac{}{}{0pt}{}{" + num + "}{" + den + "}";
        case "lin": return "{" + num + "}/{" + den + "}";
        case "skw": return "{}^{" + num + "}\\!\\big/\\!{}_{" + den + "}";
        default: return "\\frac{" + num + "}{" + den + "}";
      }
    }
    case "rad": {
      const degree = enabled("degHide") ? "" : arg("deg");
      return "\\sqrt"+(degree ? "["+degree+"]" : "")+"{"+arg("e")+"}";
    }
    case "d": {
      const left = value(child(props, "begChr"), "(");
      const right = value(child(props, "endChr"), ")");
      const sep = value(child(props, "sepChr"), "|");
      const entries = Array.from(node.children).filter(n => n.localName === "e");
      const grow = enabled("grow", true) && [left, right, entries.length > 1 ? sep : ""]
        .every(mark => (mark === "" || (mark.length === 1 && "()[]{}|/<>".includes(mark))) || fences.has(mark));
      const middle = delimiter(sep, "\\middle", grow);
      return delimiter(left, "\\left", grow) + entries.map(read).join(middle) +
        delimiter(right, "\\right", grow);
    }
  }
  const parts = Array.from(node.children).map(read);
  if (node.localName === "mr") return parts.join(" & ");
  if (node.namespaceURI === math && (node.localName === "m" || node.localName === "eqArr")) {
    const rows = parts.filter((_, i) => ["mr", "e"].includes(node.children[i].localName));
    return "\\begin{matrix}"+rows.join(" \\\\ ")+"\\end{matrix}";
  }
  return parts.join("");
}

export function artworkBox(frame: Box, text: Box, [left, top, right, bottom]: number[]): Box | undefined {
  // DrawingML's fillRect is relative to the full shape. Elucidate sizes
  // the editable math layer to the inset text area instead.
  const box = {
    x: (frame.x - text.x + frame.width * left) / text.width,
    y: (frame.y - text.y + frame.height * top) / text.height,
    width: frame.width * (1 - left - right) / text.width,
    height: frame.height * (1 - top - bottom) / text.height,
  };
  if (box.width > 0 && box.height > 0 && Object.values(box).every(n => Math.abs(n) <= 16)) return box;
}
