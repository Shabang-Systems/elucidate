import { diagramBox, diagramCycle, diagramRoots, diagramRow, hierarchyRows, type DiagramNode } from "./diagram-layout";
import { diagramPart, diagramShape } from "./diagram-shapes";
import { child, first, num } from "./xml";
import type { Box } from "../scene";

function arrow(tree:Element, node:DiagramNode, style:Element|undefined, x:number,y:number,width:number,height:number,rotation=0) {
  diagramShape(tree,{x:x-width/2,y:y-height/2,width,height},"rightArrow",
    {id:node.next ?? node.id+"-next",style},rotation);
}

function link(tree:Element, id:string, x:number,y:number,dx:number,dy:number) {
  if (!dx && !dy) return;
  diagramShape(tree,{x:Math.min(x,x+dx),y:Math.min(y,y+dy),width:Math.abs(dx),height:Math.abs(dy)},"line",{id});
}

export function hierarchyDiagram(tree:Element, roots:DiagramNode[], styles:Map<string,Element>, frame:Box, gap:number) {
  const rows = hierarchyRows(roots,gap);
  const left = Math.min(...rows.map(r=>r.x)), right = Math.max(...rows.map(r=>r.x));
  const levels = Math.max(...rows.map(r=>r.y));
  const w = Math.min(frame.width/(1+right-left),frame.height/(.5+levels*(.5+gap)));
  const boxes = new Map<DiagramNode,Box>();
  for (const row of rows) {
    const x = frame.width/2 + (row.x-(left+right)/2-.5)*w;
    const y = frame.height/2 + ((row.y-levels/2)*(.5+gap)-.25)*w;
    const box = {x,y,width:w,height:w/2};
    boxes.set(row.node,box);
    if (!row.parent) continue;
    const origin = boxes.get(row.parent)!;
    const cx = origin.x+w/2, top = origin.y+w/2;
    const joint = row.node.assistant ? y+w/4 : y-gap*w/2;
    const end = row.node.assistant ? x+(x<origin.x ? w : 0) : x+w/2;
    const id = row.node.parentLink ?? row.node.id+"-parent";
    link(tree,id,cx,top,0,joint-top);
    link(tree,id,cx,joint,end-cx,0);
    if (!row.node.assistant) link(tree,id,end,joint,0,y-joint);
  }
  const size = Math.min(...rows.map(({node}) => {
    const lines = Array.from(child(node.point,"t")?.children ?? []).filter(p=>p.localName === "p");
    const chars = Math.max(1,...lines.map(p=>Array.from(p.getElementsByTagNameNS("*","t")).map(t=>t.textContent).join("").length));
    return Math.min(w/(.46*chars),w/(2.8*Math.max(1,lines.length)));
  }));
  for (const [node,box] of boxes) diagramShape(tree,box,"rect",diagramPart(node,styles,size));
}

export function diagramTree(model:Element, extent:Element, layout?:Element, colors?:Element) {
  const tree = model.ownerDocument.createElementNS(model.namespaceURI,"spTree");
  const roots = diagramRoots(model);
  const width = num(extent,"cx"), height = num(extent,"cy"), frame = {x:0,y:0,width,height};
  if (!roots.length || !(width>0 && height>0)) return tree;
  const styles = new Map(Array.from(colors?.children ?? []).map(s=>[s.getAttribute("name") ?? "",s]));
  const constraints = Array.from(layout?.getElementsByTagNameNS("*","constr") ?? []);
  const factor = (type:string, name:string, fallback:number) => num(constraints.find(c=>
    c.getAttribute("type")===type && c.getAttribute("forName")===name && c.hasAttribute("fact")),"fact",fallback);
  const algorithm = first(layout,"alg")?.getAttribute("type");
  const shapes = Array.from(layout?.getElementsByTagNameNS("*","shape") ?? []).map(s=>s.getAttribute("type"));
  const connector = styles.get("sibTrans2D1");
  const n = roots.length;
  const branched = roots.some(node=>node.children.length);
  if (!branched && algorithm === "cycle" && n>1) {
    const cycle = diagramCycle(frame,n);
    for (const [i,node] of roots.entries()) {
      const {box,angle,x,y} = cycle[i];
      diagramShape(tree,box,"ellipse",diagramPart(node,styles,box.width*.54));
      arrow(tree,node,connector,x,y,box.width*.26,box.height*.34,angle);
    }
  } else if (!branched && algorithm === "snake" && roots.some(node=>node.parts.some(p=>first(p,"blipFill")))) {
    const gap = Math.max(0,factor("h","sibTrans",.1));
    // Reserve space around the strip as well as between the rows.
    const h = Math.min(height/(n+(n-1)*gap+3*gap),width/3), w = 3*h;
    for (const [i,node] of roots.entries()) {
      const row = {x:(width-w)/2,y:(height-h*(n+(n-1)*gap))/2+i*h*(1+gap),width:w,height:h};
      const label = diagramBox(row,factor("l","rect1",.04),factor("t","rect1",.13),factor("w","rect1",.96),factor("h","rect1",.9));
      diagramShape(tree,label,"rect",{...diagramPart(node,styles,h*.53,"rect1"),inset:w*.245});
      const part = node.parts.find(p=>first(p,"blipFill"));
      if (part) diagramShape(tree,diagramBox(row,0,0,factor("w","rect2",.21),3*factor("h","rect2",.315)),
        "rect",{id:node.id,picture:first(part,"blipFill")});
    }
  } else if (branched && algorithm === "lin" && shapes.includes("roundRect")
    && roots.every(node=>node.children.every(c=>!c.children.length))) {
    const rows = diagramRow(frame,n,1/3,1.08);
    for (const [i,node] of roots.entries()) {
      const row = rows[i], w = row.width;
      const size = w/6;
      diagramShape(tree,diagramBox(row,0,0,.83,.52),"roundRect",{...diagramPart(node,styles,size),inset:w*.09,top:w*.064});
      for (const [j,sub] of node.children.entries()) {
        const box = diagramBox(row,.17,.307+.693*j/node.children.length,.83,.693/node.children.length);
        diagramShape(tree,box,"roundRect",{...diagramPart(sub,styles,size),style:styles.get("fgAcc1"),inset:.04*w,top:w*.064,bullet:true});
      }
      if (i<n-1) arrow(tree,node,connector,row.x+w*1.09,row.y+w/6,w*.267,w*.207);
    }
  } else if (algorithm === "hierChild" || branched) {
    hierarchyDiagram(tree,roots,styles,frame,Math.max(0,factor("sp","hierRoot1",.21)));
  } else {
    const chevron = shapes.includes("chevron");
    const gap = Math.max(-.9,chevron ? factor("w","parTxOnlySpace",-.1) : factor("w","sibTrans",.1));
    const ratio = chevron ? .4 : Math.max(.01,factor("h","node",.6));
    const rows = diagramRow(frame,n,gap,ratio);
    for (const [i,node] of roots.entries()) {
      diagramShape(tree,rows[i],chevron ? "chevron" : "rect",
        diagramPart(node,styles,rows[i].height*.76));
    }
  }
  return tree;
}
