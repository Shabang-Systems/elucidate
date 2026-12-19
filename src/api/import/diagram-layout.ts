import type { Box } from "../scene";
import { child, num } from "./xml";

export type DiagramNode = {
  id: string; point: Element; children: DiagramNode[]; assistant: boolean;
  parts: Element[]; next?: string; parentLink?: string;
};

// Model order is independent of sibling order. Retain each data point once,
// even when connections arrive out of order or the model has an orphan.
export function diagramRoots(model: Element) {
  const nodes = new Map<string, DiagramNode>();
  const roots: DiagramNode[] = [];
  const parts: Element[] = [];
  for (const point of child(model,"ptLst")?.children ?? []) {
    const id = point.getAttribute("modelId"), kind = point.getAttribute("type") ?? "node";
    if (kind === "pres") parts.push(point);
    else if (id && ["node","asst"].includes(kind))
      nodes.set(id, {id,point,children:[],assistant:kind === "asst",parts:[]});
  }
  for (const part of parts) {
    const id = child(part,"prSet")?.getAttribute("presAssocID");
    if (id) nodes.get(id)?.parts.push(part);
  }
  const edges = Array.from(child(model,"cxnLst")?.children ?? []).sort((a,b) => num(a,"srcOrd") - num(b,"srcOrd"));
  const parents = new Map<string,DiagramNode>();
  const ordered = new Set<DiagramNode>();
  for (const edge of edges) {
    if ((edge.getAttribute("type") ?? "parOf") !== "parOf") continue;
    const node = nodes.get(edge.getAttribute("destId") ?? "");
    if (!node || ordered.has(node)) continue;
    ordered.add(node);
    node.next = edge.getAttribute("sibTransId") ?? undefined;
    node.parentLink = edge.getAttribute("parTransId") ?? undefined;
    const parent = nodes.get(edge.getAttribute("srcId") ?? "");
    if (!parent) continue;
    let ancestor: DiagramNode | undefined = parent, depth = 0;
    while (ancestor && ancestor !== node && depth++ < 128) ancestor = parents.get(ancestor.id);
    if (ancestor) continue;
    parents.set(node.id,parent);
    parent.children.push(node);
  }
  for (const node of nodes.values()) ordered.add(node);
  for (const node of ordered) if (!parents.has(node.id)) roots.push(node);
  return roots;
}

// Pack sibling subtrees by the widest occupied row, allowing a short branch
// to sit beside a deeper one. Assistants sit between manager and reports.
export function hierarchyRows(nodes: DiagramNode[], gap: number, depth = 0) {
  const rows: {node: DiagramNode; x:number; y:number; parent?:DiagramNode}[] = [];
  const edge = new Map<number,number>();
  for (const node of nodes) {
    const branch: typeof rows = [{node,x:0,y:0}];
    const assistants = node.children.filter(c=>c.assistant && !c.children.length);
    if (depth < 128 && node.children.length) {
      const reports = hierarchyRows(node.children.filter(c=>!c.assistant || c.children.length),gap,depth+1);
      const center = (reports[0]?.x ?? 0) + (reports.filter(r=>!r.y).slice(-1)[0]?.x ?? 0);
      assistants.forEach((child,i) => branch.push({node:child,x: (i%2 ? .5 : -.5)*(1+gap),y:1+Math.floor(i/2),parent:node}));
      for (const row of reports) branch.push({...row,x:row.x-center/2,y:row.y+1+Math.ceil(assistants.length/2),parent:row.parent ?? node});
    }
    let shift = 0;
    for (const row of branch) shift = Math.max(shift, (edge.get(row.y) ?? -Infinity)+1+gap-row.x);
    for (const row of branch) {
      row.x += shift;
      edge.set(row.y,Math.max(edge.get(row.y) ?? -Infinity,row.x));
      rows.push(row);
    }
  }
  return rows;
}

export function diagramBox(container: Box, left:number, top:number, width:number, height:number): Box {
  return {x:container.x+left*container.width,y:container.y+top*container.height,
    width:width*container.width,height:height*container.height};
}

export function diagramRow(frame:Box, count:number, gap:number, ratio:number) {
  const span = count+(count-1)*gap;
  const width = Math.min(frame.width/span,frame.height/ratio), height = width*ratio;
  const x = (frame.width-width*span)/2, y = (frame.height-height)/2;
  return Array.from({length:count},(_,i)=>({x:x+i*width*(1+gap),y,width,height}));
}


// Odd cycles lack a bottom vertex. Fit the occupied polygon, with arrows
// halfway along each chord. Two opposite arrows need separate lanes.
export function diagramCycle({width,height}:Box, n:number) {
  const step = 2*Math.PI/n, sine = Math.sin(step/2);
  const k = .75/sine;
  const span = n%2 ? 1+Math.cos(step/2) : 2;
  const across = n===2 ? 1.44 : 1+2*k*Math.sin(Math.round(n/4)*step);
  const diameter = Math.min(width/across,height/(1+k*span));
  const radius = k*diameter, center = height/2+radius*(1-span/2);
  const chord = n===2 ? diameter*.55 : radius*Math.cos(step/2);
  return Array.from({length:n},(_,i) => {
    const angle = i*step, middle = angle+step/2;
    const x = width/2 + radius*Math.sin(angle)-diameter/2;
    const y = center - radius*Math.cos(angle)-diameter/2;
    return {box:{x,y,width:diameter,height:diameter}, angle:middle*180/Math.PI,
      x:width/2+chord*Math.sin(middle), y:center-chord*Math.cos(middle)};
  });
}
