import { defaultText, defaultType, type TextRun, type Typography } from "../style";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import type { Palette } from "./paint";
import { child, first, num } from "./xml";
import { latex } from "./equation";

const faces = new Map<string,string>();
const measure = document.createElement("canvas").getContext("2d")!;
export function typeLayer(chain: Element[], box: Box, palette: Palette, theme: Element, scale: number, slide: number): Artwork | undefined {
  const body = child(chain[0],"txBody");
  if (!body) return;
  const paragraphs = Array.from(body.children).filter(n => n.localName === "p");
  const p = paragraphs[0];
  const defaults = chain.map(n => first(n,"lvl1pPr"));
  const para = [child(p,"pPr"),...defaults];
  const runs = [first(p,"rPr"),...para.map(n => child(n,"defRPr"))];
  const attr = (list: (Element|undefined)[], key:string) => list.find(n => n?.hasAttribute(key))?.getAttribute(key);
  const bodyProps = chain.map(n => first(n,"bodyPr"));
  const inset = (key:string, fallback:number) => Number(attr(bodyProps,key) ?? fallback)*scale;
  const l = inset("lIns",91440), t = inset("tIns",45720);
  const width = Math.max(1,box.width-l-inset("rIns",91440));
  const height = Math.max(1,box.height-t-inset("bIns",45720));
  const size = Math.max(1,Math.min(1024,Number(attr(runs,"sz") ?? 1800)*127*scale));
  const latin = attr(runs.map(r => child(r,"latin")),"typeface") ?? "+mn-lt";
  const family = latin.startsWith("+") ? child(first(theme,latin.startsWith("+mj")?"majorFont":"minorFont"),"latin")?.getAttribute("typeface") : latin;
  const bold = attr(runs,"b") === "1", italic = attr(runs,"i") === "1";
  const face = bold ? (italic ? "boldItalic" : "bold") : italic ? "italic" : "regular";
  const align = attr(para,"algn"), anchor = attr(bodyProps,"anchor");
  const requested = family || "Calibri";
  if (!faces.has(requested)) {
    // FontFaceSet.check also returns true for an unknown system family.
    const widths = ["monospace","serif"].map(base => {
      measure.font = "48px " + JSON.stringify(requested) + ", " + base;
      return measure.measureText("MWim.01234").width;
    });
    faces.set(requested, widths[0] === widths[1] ? requested : "Carlito");
  }
  const font = faces.get(requested)!;
  const type: Typography = { ...defaultType, size, face, font,
    strikethrough: attr(runs,"strike") === "sngStrike",
    align: align === "ctr" ? "center" : align === "r" ? "right" : "left",
    vertical: anchor === "ctr" ? "middle" : anchor === "b" ? "bottom" : "top",
    lineHeight: Math.min(500,Math.max(50,120*num(first(para.find(n => first(n,"lnSpc")),"spcPct"),"val",100000)/100000)),
    bullet: first(p,"buChar") ? "disc" : "none",
  };
  const fill = palette.paint(runs.find(r => child(r,"solidFill")),palette.paint(first(chain[0],"fontRef"),palette.paint(first(theme,"dk1"),"#000000")));
  const area = {x:box.x+l,y:box.y+t,width,height};
  if (first(body,"oMath")) {
    const source = paragraphs.map(p => Array.from(p.children).map(n => n.localName === "r" ?
      (first(n,"t")?.textContent ? "\\text{"+latex(n)+"}" : "") : latex(n)).join("")).join("\\\\ ");
    if (source) return {...area,content:{kind:"math",source},style:{...defaultText,typography:null,fill}};
  }
  let text = "";
  const marks: TextRun[] = [];
  for (const [i, paragraph] of paragraphs.entries()) {
    if (i) text += "\n";
    for (const run of paragraph.children) {
      if (run.localName === "br") text += "\n";
      const start = text.length;
      text += run.getAttribute("type") === "slidenum" ? String(slide) : child(run,"t")?.textContent ?? "";
      if (text.length === start) continue;
      const props = child(run,"rPr");
      const b = num(props,"b",Number(bold)) === 1, it = num(props,"i",Number(italic)) === 1;
      const underline = !!props?.getAttribute("u") && props.getAttribute("u") !== "none";
      if (b !== bold || it !== italic || underline) marks.push({start,end:text.length,bold:b,italic:it,underline});
    }
  }
  if (!text.trim()) return;
  if (marks.length) type.runs = marks;
  measure.font = (bold ? "bold " : "")+size+'px "'+font+'", Arial';
  const measured = Math.max(...text.split("\n").map(line => measure.measureText(line).width));
  if (measured > width && (measured < 1.1*width || attr(bodyProps,"wrap") === "none")) {
    area.width = measured + size*.1;
    area.x -= (area.width-width)*(type.align === "center" ? .5 : type.align === "right" ? 1 : 0);
  }
  return {...area,content:{kind:"text",text},style:{...defaultText,fill,typography:type}};
}
