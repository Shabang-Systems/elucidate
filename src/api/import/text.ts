import type { MathLabel } from "./math-label";
import { defaultText, defaultType, type TextRun, type Typography } from "../style";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import type { Palette } from "./paint";
import { child, first, num } from "./xml";
import { naturalTextSize } from "../../components/text-metrics";
import { readBullet } from "./list";
import { equation } from "../media/math";
import { latex } from "./equation";

const attr = (list: (Element|undefined)[], key:string) => list.find(n => n?.hasAttribute(key))?.getAttribute(key);

function readRun(nodes: (Element | undefined)[], scale: number, palette: Palette, fallback: string, fontScale: number) {
  const points = Number(attr(nodes, "sz") ?? 1800) / 100;
  const fitted = fontScale === 1 ? points : Math.round(points * fontScale);
  return {
    size: Math.max(1, Math.min(1024, fitted * 12700 * scale)),
    fill: palette.paint(nodes.find(r => child(r, "solidFill")), fallback),
    bold: attr(nodes, "b") === "1",
    italic: attr(nodes, "i") === "1",
    underline: (attr(nodes, "u") ?? "none") !== "none",
    strikethrough: (attr(nodes, "strike") ?? "noStrike") !== "noStrike",
  };
}

const faces = new Map<string,string>();
const measure = document.createElement("canvas").getContext("2d")!;
export function typeLayer(chain: Element[], box: Box, palette: Palette, theme: Element, scale: number, slide: number): (Artwork & { label?: MathLabel }) | undefined {
  const body = child(chain[0],"txBody");
  if (!body) return;
  const paragraphs = Array.from(body.children).filter(n => n.localName === "p");
  const p = paragraphs[0];
  const defaults = chain.map(n => first(n,"lvl1pPr"));
  const para = [child(p,"pPr"),...defaults];
  const runs = [Array.from(p?.getElementsByTagNameNS("*","rPr") ?? []).find(n => n.namespaceURI === p.namespaceURI),...para.map(n => child(n,"defRPr"))];
  const bodyProps = chain.map(n => first(n,"bodyPr"));
  const inset = (key:string, fallback:number) => Number(attr(bodyProps,key) ?? fallback)*scale;
  const l = inset("lIns",91440), t = inset("tIns",45720);
  const width = Math.max(1,box.width-l-inset("rIns",91440));
  const height = Math.max(1,box.height-t-inset("bIns",45720));
  const autoFit = child(bodyProps.find(Boolean), "normAutofit");
  const fontScale = num(autoFit, "fontScale", 100000) / 100000;
  const fallback = palette.paint(first(chain[0],"fontRef"),palette.paint(first(theme,"dk1"),"#000000"));
  const base = readRun(runs, scale, palette, fallback, fontScale);
  const { size, fill, bold, italic, underline, strikethrough } = base;
  const latin = attr(runs.map(r => child(r,"latin")),"typeface") ?? "+mn-lt";
  const family = latin.startsWith("+") ? child(first(theme,latin.startsWith("+mj")?"majorFont":"minorFont"),"latin")?.getAttribute("typeface") : latin;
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
    underline, strikethrough,
    letterSpacing: Number(attr(runs, "spc") ?? 0) * 127 * scale,
    align: align === "ctr" ? "center" : align === "r" ? "right" : "left",
    vertical: anchor === "ctr" ? "middle" : anchor === "b" ? "bottom" : "top",
    lineHeight: Math.min(500,Math.max(50,120*num(first(para.find(n => first(n,"lnSpc")),"spcPct"),"val",100000)/100000)),
    bullet: readBullet(para[0]),
  };
  if (type.bullet !== "none" && para[0]?.hasAttribute("indent")) {
    type.bulletGap = Math.max(0, Math.min(1024, -num(para[0], "indent") * scale - size));
  }
  const area = {x:box.x+l,y:box.y+t,width,height};
  if (first(body,"oMath")) {
    const lines = paragraphs.map(line => latex(line, { palette, fill })).filter(Boolean);
    const aligned = type.align !== "center";
    const env = aligned ? "aligned" : "gathered";
    const rows = lines.map(line => !aligned ? line : type.align === "right" ? line + "&" : "&" + line);
    const source = lines.length > 1
      ? "\\begin{" + env + "}" + rows.join("\\\\ ") + "\\end{" + env + "}"
      : lines[0];
    if (source) {
      // A single display equation includes line leading and side bearings.
      // MathJax's viewBox is measured in thousandths of an em.
      if (lines.length === 1 && first(body, "oMathPara")) {
        const em = num(first(first(body, "oMath"), "rPr"), "sz", num(first(p, "endParaRPr"), "sz", 1800)) * 127 * scale;
        try {
          const layout = equation(source);
          if (layout.height <= 1200 && em > 0) {
            const unit = Math.min(em/1000, width/layout.width, height/layout.height);
            area.width = unit * layout.width;
            area.height = unit * layout.height;
            area.x += (width - area.width)/2;
            area.y += Math.max(0, Math.min(height - area.height, .95*em - unit*layout.baseline));
          }
        } catch {
          // Keep unsupported source editable using its original text box.
        }
      }
      const label = child(child(p,"r"),"t")?.textContent;
      const substitute = font !== requested && face === "regular" && type.align === "left" &&
        height > 2*size && label && source.startsWith("\\textsf{" + label + "}\\left(");
      return {...area, ...(substitute ? {label:{text:label, font, size, fill}} : {}),content:{kind:"math",source},style:{...defaultText,typography:null,fill}};
    }
  }
  let text = "";
  const marks: TextRun[] = [];
  for (const [i, paragraph] of paragraphs.entries()) {
    if (i) text += "\n";
    if (type.bullet !== "none") text += "\t".repeat(Math.max(0, Math.min(8, num(child(paragraph, "pPr"), "lvl"))));
    for (const run of paragraph.children) {
      if (run.localName === "br") text += "\n";
      const start = text.length;
      text += run.getAttribute("type") === "slidenum" ? String(slide) : child(run,"t")?.textContent ?? "";
      if (text.length === start) continue;
      const props = child(run,"rPr");
      const inherited = [props, child(child(paragraph, "pPr"), "defRPr"), ...runs.slice(2)];
      const current = readRun(inherited, scale, palette, fallback, fontScale);
      const overrides = Object.entries(current).filter(([key, value]) => value !== base[key as keyof typeof base]);
      if (overrides.length) marks.push({ start, end: text.length, ...Object.fromEntries(overrides) });
    }
  }
  if (!text.trim()) return;
  if (marks.length) type.runs = marks;
  const single = (font === "Carlito" || font === "Calibri") && fontScale === 1 &&
    !text.includes("\n") && !marks.some(mark => mark.size);
  const { width: measured, height: line, baseline } = naturalTextSize(text, type, single);
  const wrap = attr(bodyProps, "wrap");
  const fixed = wrap === "square" && child(bodyProps[0], "noAutofit");
  if (measured > width && (!fixed && measured < 1.1*width || wrap === "none")) {
    area.width = measured + size*.1;
    area.x -= (area.width-width)*(type.align === "center" ? .5 : type.align === "right" ? 1 : 0);
  }
  if (baseline !== undefined && measured <= area.width) {
    // Calibri's Windows ascender and descender are 1950 and 550 per
    // 2048 units. PowerPoint anchors to the font, CSS to a line box.
    const ascent = 1950 * size / 2048, descent = 550 * size / 2048;
    const free = Math.max(0, height - Math.round(line));
    const fraction = type.vertical === "bottom" ? 1 : type.vertical === "middle" ? .5 : 0;
    const target = ascent * Math.min(1, type.lineHeight / 120);
    area.y += target + fraction * (height - descent - target - free) - baseline;
  }
  return {...area,content:{kind:"text",text},style:{...defaultText,fill,typography:type}};
}
