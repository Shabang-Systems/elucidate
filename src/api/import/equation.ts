import { child } from "./xml";

const math = "http://schemas.openxmlformats.org/officeDocument/2006/math";
const escaped: Record<string, string> = {
  "\\": "\\backslash{}", "^": "\\hat{}", "~": "\\sim{}", "−": "-",
};

function literal(text: string) {
  return text.replace(/[\\{}&%#$_^~−]/g, c => escaped[c] ?? "\\" + c);
}

function value(node: Element | undefined, fallback = "") {
  return node?.getAttributeNS(math, "val") ?? node?.getAttribute("m:val") ?? fallback;
}

// Office Math stores nested expressions as arguments, including matrix cells.
export function latex(node?: Element): string {
  if (!node || node.localName.endsWith("Pr")) return "";
  const arg = (name: string) => latex(child(node, name));
  const props = child(node, node.localName + "Pr");
  switch (node.localName) {
    case "t": return literal(node.textContent ?? "");
    case "r": {
      const text = arg("t");
      if (!text) return "";
      if (node.namespaceURI !== math) {
        const bold = props?.getAttribute("b") === "1";
        if (bold && /^[\w :.,-]+$/.test(text)) return "\\mathbfsf{" + text.replace(/ /g, "~") + "}";
        return (bold ? "\\textbf{" : "\\textsf{") + text + "}";
      }
      const style = value(child(props, "sty"));
      if (child(props, "nor")) return "\\text{" + text + "}";
      if (style === "p" && /[a-zA-Z]/.test(text)) return "\\mathrm{" + text + "}";
      if (style === "b" || style === "bi") return (style === "b" ? "\\mathbf{" : "\\mathbfit{") + text + "}";
      return text;
    }
    case "sSub": return "{"+arg("e")+"}_{"+arg("sub")+"}";
    case "sSup": return "{"+arg("e")+"}^{"+arg("sup")+"}";
    case "sSubSup": return "{"+arg("e")+"}_{"+arg("sub")+"}^{"+arg("sup")+"}";
    case "f": return "\\frac{"+arg("num")+"}{"+arg("den")+"}";
    case "rad": {
      const degree = arg("deg");
      return "\\sqrt"+(degree ? "["+degree+"]" : "")+"{"+arg("e")+"}";
    }
    case "d": {
      const left = literal(value(child(props, "begChr"), "(")) || ".";
      const right = literal(value(child(props, "endChr"), ")")) || ".";
      const sep = literal(value(child(props, "sepChr"), "|"));
      const entries = Array.from(node.children).filter(n => n.localName === "e");
      return "\\left"+left+entries.map(latex).join("\\middle"+sep)+"\\right"+right;
    }
  }
  const parts = Array.from(node.children).map(latex);
  if (node.localName === "mr") return parts.join(" & ");
  if (node.namespaceURI === math && (node.localName === "m" || node.localName === "eqArr")) {
    const rows = parts.filter((_, i) => ["mr", "e"].includes(node.children[i].localName));
    return "\\begin{matrix}"+rows.join(" \\\\ ")+"\\end{matrix}";
  }
  return parts.join("");
}
