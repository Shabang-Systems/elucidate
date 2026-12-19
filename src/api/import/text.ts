import { officeTrackingDelta } from "./tracking";
import { scriptRanges } from "./script-font";
import { renderedFont } from "../media/font-family";
import { expandPageText, pageField } from "../page-number";
import { officeAscent, officeTextBox } from "./text-placement";
import type { MathPreview } from "./math-label";
import { defaultText, defaultType, type TextRun, type Typography } from "../style";
import type { Box } from "../scene";
import type { Artwork } from "../media/pdf";
import type { Palette } from "./paint";
import { child, first, num, percentage } from "./xml";
import { listRows, softBreak } from "../list";
import { measureMarkerWidth } from "../../components/text-metrics";
import { paragraphStyle, readBullet } from "./list";
import { equation } from "../media/math";
import { latex } from "./equation";

const attr = (list: (Element|undefined)[], key:string) => list.find(n => n?.hasAttribute(key))?.getAttribute(key);

function readRun(nodes: (Element | undefined)[], scale: number, palette: Palette, fallback: string, fontScale: number) {
  const points = Number(attr(nodes, "sz") ?? 1800) / 100;
  const cap = attr(nodes, "cap");
  const outline = nodes.map(node => child(node, "ln")).find(Boolean);
  const outlined = outline && !child(outline, "noFill");
  const casing: Typography["casing"] = cap === "all" ? "uppercase" : cap === "small" ? "small-caps" : "normal";
  const fitted = fontScale === 1 ? points : Math.round(points * fontScale);
  return {
    casing,
    letterSpacing: Number(attr(nodes, "spc") ?? 0) * 127 * scale,
    kerning: fitted * 100 >= Number(attr(nodes, "kern") ?? 0),
    stroke: outlined ? palette.paint(outline, defaultText.stroke) : defaultText.stroke,
    strokeWidth: outlined ? Math.max(0, Math.min(100, num(outline, "w", 12700) * scale)) : 0,
    size: Math.max(1, Math.min(1024, fitted * 12700 * scale)),
    fill: palette.paint(nodes.find(r => child(r, "solidFill") || child(r, "noFill") || child(r, "hlinkClick")), fallback),
    bold: ["1","true","on"].includes(attr(nodes, "b") ?? ""),
    italic: ["1","true","on"].includes(attr(nodes, "i") ?? ""),
    underline: (attr(nodes, "u") ?? "none") !== "none",
    strikethrough: (attr(nodes, "strike") ?? "noStrike") !== "noStrike",
  };
}

function readFonts(runs: (Element | undefined)[], palette: Palette, text: string) {
  const latin = attr(runs.map(r => child(r, "latin")), "typeface") || "+mn-lt";
  const primary = palette.font(latin);
  const language = [attr(runs, "lang"), attr(runs, "altLang")].find(tag => tag && /^(ja|ko|zh)\b/i.test(tag));
  const parts: { start: number; end: number; font: string }[] = [];
  for (const { start, end, slot, script } of scriptRanges(text, language ?? "")) {
    let font = primary;
    if (slot !== "latin") {
      const theme = latin.startsWith("+mj") ? "+mj-" : "+mn-";
      const face = attr(runs.map(r => child(r, slot)), "typeface") || theme + slot;
      font = palette.font(face, slot, script, primary);
    }
    const previous = parts[parts.length - 1];
    if (previous?.font === font) previous.end = end;
    else parts.push({ start, end, font });
  }
  return parts;
}

export function typeLayer(chain: Element[], box: Box, palette: Palette, theme: Element, scale: number, slide: number, cellStyles: (Element | undefined)[] = []): (Artwork & { preview?: MathPreview }) | undefined {
  const body = child(chain[0],"txBody");
  if (!body) return;
  const paragraphs = Array.from(body.children).filter(n => n.localName === "p");
  const p = paragraphs[0];
  const initial = paragraphStyle(p, chain);
  const para = initial.cascade;
  const firstRun = Array.from(p?.children ?? []).find(n => n.localName === "r" || n.localName === "fld");
  const runs = [child(firstRun, "rPr"), ...initial.defaults, ...cellStyles];
  const bodyProps = chain.map(n => first(n,"bodyPr"));
  const cell = child(chain[0], "tcPr");
  const inset = (key:string, fallback:number) => Number(cell?.getAttribute("mar"+key[0].toUpperCase()) ?? attr(bodyProps,key) ?? fallback)*scale;
  const l = inset("lIns",91440), t = inset("tIns",45720);
  const width = Math.max(1,box.width-l-inset("rIns",91440));
  const height = Math.max(1,box.height-t-inset("bIns",45720));
  const autoFit = child(bodyProps.find(Boolean), "normAutofit");
  const fontScale = percentage(autoFit, "fontScale", 1);
  const reduction = percentage(autoFit, "lnSpcReduction");
  const ink = cellStyles.reduceRight<string>((value, style) => palette.paint(style, value), palette.paint(first(theme,"dk1"),"#000000"));
  const fallback = palette.paint(first(chain[0],"fontRef"),ink);
  const base = readRun(runs, scale, palette, fallback, fontScale);
  const { size, fill, stroke, strokeWidth, bold, italic, underline, strikethrough } = base;
  const font = readFonts(runs, palette, child(firstRun, "t")?.textContent ?? "")[0].font;
  const substituteFont = renderedFont(font);
  const face = bold ? (italic ? "boldItalic" : "bold") : italic ? "italic" : "regular";
  const align = attr(para,"algn"), anchor = cell?.getAttribute("anchor") ?? attr(bodyProps,"anchor");
  const spacing = para.map(node => child(node, "lnSpc")).find(Boolean);
  const exact = num(child(spacing, "spcPts"), "val");
  const lineHeight = exact > 0 ? exact * 12700 * scale / size
    : 120 * (percentage(child(spacing, "spcPct"), "val", 1) - reduction);
  const type: Typography = { ...defaultType, size, face, font, casing: base.casing,
    underline, strikethrough, ...(!base.kerning && { kerning: false }),
    letterSpacing: base.letterSpacing,
    align: align === "ctr" ? "center" : align === "r" ? "right" : "left",
    vertical: anchor === "ctr" ? "middle" : anchor === "b" ? "bottom" : "top",
    lineHeight: Math.min(500, Math.max(50, lineHeight)),
    bullet: readBullet(...para),
  };
  if (type.bullet !== "none") {
    type.bulletAlign = "start";
    const source = para.find(node => child(node, "buFont") || child(node, "buFontTx"));
    const family = child(source, "buFont")?.getAttribute("typeface");
    if (family && !family.startsWith("+")) {
      type.bulletFont = palette.font(family);
    }
  }
  const indent = attr(para, "indent");
  if (type.bullet && type.bullet !== "none" && indent != null && Number.isFinite(Number(indent))) {
    const hanging = -Number(indent) * scale;
    const gutter = Number(attr(para, "marL")) * scale / (initial.depth + 1);
    const offset = gutter - hanging;
    if (Math.abs(offset) > .01 && Math.abs(offset - (size - measureMarkerWidth(type, listRows("", type.bullet)[0].marker))) < 1) {
      type.bulletAlign = "end";
    }
    type.bulletGap = Math.max(0, Math.min(1024, (type.bulletAlign === "end" ? gutter : hanging) - size));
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
      const above = paragraphs.length === 2 && !first(p,"oMath") && !!first(paragraphs[1],"oMath") &&
        attr(bodyProps,"wrap") === "none" && p.getElementsByTagNameNS("*","r").length === 1 && !first(p,"br") && !first(p,"fld") &&
        type.vertical === "top" && type.bullet === "none" && type.lineHeight === 120 && !type.letterSpacing &&
        !italic && !underline && !strikethrough && base.casing === "normal";
      const inline = face === "regular" && source.startsWith("\\textsf{" + label + "}\\left(");
      const trailing = paragraphs.length === 1 && face === "regular" && type.bullet === "none" &&
        !type.letterSpacing && !underline && !strikethrough && !strokeWidth && base.casing === "normal" &&
        source.startsWith("\\left(") && source.endsWith("\\right)\\textsf{" + label + "}");
      const substitute = font !== substituteFont && type.align === "left" && label &&
        (trailing || (height > 2*size && (above || inline)));
      const formula = lines[lines.length-1];
      const prime = (lines.length === 1 || above) && formula?.includes("′");
      const baseline = above ? size*officeAscent : height/2 + .35*size;
      const preview: MathPreview = { size, align:type.align };
      if (prime) {
        preview.formula = formula;
        if (above) preview.headingBaseline = baseline;
      }
      if (substitute) preview.label = { text:label, font:substituteFont, fill, bold, baseline,
        position: above ? "above" : trailing ? "after" : "before" };
      return { ...area, content:{kind:"math",source}, style:{...defaultText,typography:null,fill},
        ...(chain[0].parentElement?.localName === "Choice" && (prime || substitute) && {preview}) };
    }
  }
  let text = "";
  const lineBreak = type.bullet === "none" ? "\n" : softBreak;
  const marks: TextRun[] = [];
  for (const [i, paragraph] of paragraphs.entries()) {
    if (i) text += "\n";
    const row = i ? paragraphStyle(paragraph, chain) : initial;
    if (type.bullet !== "none") text += "\t".repeat(row.depth);
    for (const run of paragraph.children) {
      if (run.localName === "br") text += lineBreak;
      const start = text.length;
      text += run.getAttribute("type") === "slidenum" ? pageField : (child(run,"t")?.textContent ?? "").replace(/\n/g, lineBreak);
      if (text.length === start) continue;
      const props = child(run,"rPr");
      const inherited = [props, ...row.defaults, ...cellStyles];
      const current = readRun(inherited, scale, palette, fallback, fontScale);
      const overrides = Object.entries(current).filter(([key, value]) => value !== base[key as keyof typeof base]);
      const attributes = Object.fromEntries(overrides);
      for (const part of readFonts(inherited, palette, text.slice(start))) {
        if (part.font === font && !overrides.length) continue;
        marks.push({ start: start + part.start, end: start + part.end, ...attributes,
          ...(part.font !== font && { font: part.font }) });
      }
    }
  }
  if (!text.trim()) return;
  if (marks.length) type.runs = marks;
  const wrap = attr(bodyProps, "wrap");
  const fixed = wrap === "square" && child(bodyProps[0], "noAutofit");
  const automatic = font === substituteFont ? "auto" : "fallback";
  // Measure the displayed number and its neighboring runs together. Keep
  // the macro offsets in the editable text, including after line fitting.
  const display = expandPageText(text, type.runs, slide);
  const measured = display.runs === type.runs ? type : { ...type, runs: display.runs };
  type.letterSpacing = measured.letterSpacing = base.letterSpacing + officeTrackingDelta(measured, display.text, scale);
  const bounds = officeTextBox(area, measured, display.text, scale,
    wrap === "none" ? "none" : fixed ? "fixed" : automatic, exact > 0 ? "read-exact" : "read");
  type.lineHeight = measured.lineHeight;
  const style = { ...defaultText, fill, stroke, strokeWidth, typography: type };
  return { ...bounds, content: { kind: "text", text }, style };
}
