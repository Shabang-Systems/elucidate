import { child } from "./xml";

// Office Math stores nested expressions as arguments, including matrix cells.
export function latex(node?: Element): string {
  if (!node || node.localName.endsWith("Pr")) return "";
  const parts = Array.from(node.children).map(latex).filter(Boolean);
  const arg = (name: string) => latex(child(node,name));
  switch (node.localName) {
    case "t": return (node.textContent ?? "").replace(/[&%#$]/g,"\\$&").replace(/−/g,"-");
    case "sSub": return `{${arg("e")}}_{${arg("sub")}}`;
    case "sSup": return `{${arg("e")}}^{${arg("sup")}}`;
    case "sSubSup": return `{${arg("e")}}_{${arg("sub")}}^{${arg("sup")}}`;
    case "f": return `\\frac{${arg("num")}}{${arg("den")}}`;
    case "rad": return `\\sqrt{${arg("e")}}`;
    case "mr": return parts.join(" & ");
    case "m": case "eqArr": return node.prefix === "a14" ? parts.join("") :
      "\\begin{matrix}"+parts.join(" \\\\ ")+"\\end{matrix}";
    case "d": {
      const delim = (tag:string,fallback:string) => (child(child(node,"dPr"),tag)?.getAttribute("m:val") ?? fallback).replace(/[{}]/g,"\\$&") || ".";
      return "\\left"+delim("begChr","(")+arg("e")+"\\right"+delim("endChr",")");
    }
    default: return parts.join("");
  }
}
