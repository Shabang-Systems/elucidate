import type { Box } from "../scene";
import type { DiagramNode } from "./diagram-layout";
import { child, first } from "./xml";

function append(parent: Element, tag:string, attributes:Record<string,string|number> = {}) {
  const element = parent.ownerDocument.createElementNS(parent.namespaceURI,tag);
  for (const [name,value] of Object.entries(attributes)) element.setAttribute(name,String(value));
  parent.append(element);
  return element;
}

function solid(parent:Element, source:Element | undefined, fallback:string) {
  const fill = append(parent,"solidFill");
  if (source) fill.append(source.cloneNode(true));
  else append(fill,"schemeClr",{val:fallback});
}

type Part = { id:string; style?:Element; source?:DiagramNode; size?:number; picture?:Element; inset?:number; top?:number; bullet?:boolean };

// Produce ordinary DrawingML shapes for the same import pass as cached drawings.
export function diagramShape(tree: Element, box:Box, preset:string, part:Part, rotation = 0) {
  const {id,source,style,size,picture,inset,top,bullet} = part;
  const shape = append(tree,"sp",{modelId:id});
  append(shape,"cNvPr",{id});
  const props = append(shape,"spPr");
  const transform = append(props,"xfrm",{rot:Math.round(rotation*60000)});
  append(transform,"off",{x:box.x,y:box.y});
  append(transform,"ext",{cx:box.width,cy:box.height});
  append(props,"prstGeom",{prst:preset});
  const original = child(source?.point,"spPr");
  const explicit = child(original,"solidFill") ?? child(original,"gradFill") ?? child(original,"noFill");
  if (picture || explicit) props.append((picture ?? explicit)!.cloneNode(true));
  else if (preset !== "line") solid(props,child(style,"fillClrLst")?.children[0],"accent1");
  const line = child(original,"ln");
  if (line) props.append(line.cloneNode(true));
  else if (preset !== "rightArrow") {
    const stroke = append(props,"ln",{w:inset && !top ? 9525 : 25400});
    solid(stroke,child(style,"linClrLst")?.children[0],preset === "line" ? "accent1" : "lt1");
  }
  const label = child(source?.point,"t");
  if (!label || !size) return;
  const body = append(shape,"txBody");
  append(body,"bodyPr",{anchor:top ? "t" : "ctr",lIns:inset ?? 0,rIns:0,tIns:top ?? 0,bIns:0});
  const para = append(append(body,"lstStyle"),"defPPr",{algn:inset ? "l" : "ctr"});
  if (bullet) append(para,"buChar",{char:"•"});
  const font = append(para,"defRPr",{sz:100*Math.max(1,Math.round(size/12700))});
  solid(font,child(style,"txFillClrLst")?.children[0],inset && (!top || bullet) ? "dk1" : "lt1");
  for (const p of label.children) if (p.localName === "p") body.append(p.cloneNode(true));
}

export function diagramPart(node:DiagramNode, styles:Map<string,Element>, size:number, role?:string) {
  const part = node.parts.find(p => {
    const attrs = child(p,"prSet");
    return role ? attrs?.getAttribute("presName") === role : attrs?.getAttribute("presStyleLbl");
  });
  const label = child(part,"prSet")?.getAttribute("presStyleLbl") ?? "node1";
  return { id:node.id, source:node, style:styles.get(label), size, picture:first(node.point,"blipFill") };
}
