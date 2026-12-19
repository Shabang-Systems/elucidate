import type { Box } from "../scene";
import { diagramBox, type DiagramNode } from "./diagram-layout";
import { diagramPart, diagramShape } from "./diagram-shapes";
import { first, num } from "./xml";

// Snake layouts wrap at the width that gives every composite the most room.
// The label can extend below its nominal cell, so fit its painted height.
export function stripCells(frame:Box, count:number, aspect:number, depth:number, gap:number) {
  // Size the composite against the unscaled frame first. The sibling
  // spacer references its allocated height, before aspect fitting.
  const natural = Math.min(frame.width/aspect,frame.height);
  const reserve = gap*frame.height;
  let columns = 1, scale = 0;
  for (let n = 1; n <= count; n++) {
    const rows = Math.ceil(count/n);
    const across = n*natural*aspect + (n-1)*reserve;
    const down = rows*natural*depth + (rows-1)*reserve;
    const widthLimit = frame.width/across;
    if (widthLimit <= scale) break;
    const fitted = Math.min(1,widthLimit,frame.height/down);
    if (fitted > scale) {
      scale = fitted;
      columns = n;
    }
  }
  const rows = Math.ceil(count/columns);
  // Quantize down so a rounding error cannot force one more row.
  const units = 1024*columns;
  scale = Math.floor(scale*units)/units || scale;
  // A composite limited by height must also fit its overhanging label.
  // Leave the same clearance on both sides when there is horizontal slack.
  const overhang = Math.max(0,natural*depth/frame.height-1);
  // In a single row the side gutters share the composite width with
  // the picture. Wrapped rows already have their own vertical gap.
  const inside = rows === 1 && aspect > 2*gap ? aspect-2*gap : aspect;
  const gutter = overhang ? Math.max(overhang,gap/inside) : 0;
  const slack = frame.width/(scale*(columns*natural*aspect+(columns-1)*reserve))-1;
  const extra = Math.min(slack,frame.width/(natural*aspect)-1);
  const clearance = gutter + Math.max(0,Math.min(rows === 1 ? gutter : overhang,extra));
  const height = natural*scale/(1+clearance), width = height*aspect, painted = height*depth;
  const spacing = reserve*scale;
  const rowGap = scale < 1 ? Math.min(spacing,painted*gap) : spacing;
  const top = frame.y+(frame.height-rows*painted-(rows-1)*rowGap)/2;
  return Array.from({length:count},(_,i)=>{
    const row = Math.floor(i/columns), col = i%columns;
    const length = Math.min(columns,count-row*columns);
    const left = frame.x+(frame.width-length*width-(length-1)*spacing)/2;
    return {x:left+col*(width+spacing),y:top+row*(painted+rowGap),width,height};
  });
}

export function pictureStrip(tree:Element, frame:Box, nodes:DiagramNode[], styles:Map<string,Element>,
  layout:Element, factor:(type:string,name:string,fallback:number)=>number) {
  const parameters = Array.from(layout.getElementsByTagNameNS("*","param"));
  const aspect = Math.max(.01,num(parameters.find(p=>p.getAttribute("type")==="ar"),"val",3));
  const gap = Math.max(0,factor("h","sibTrans",.1));
  const x = factor("l","rect1",.04), y = factor("t","rect1",.13);
  const width = factor("w","rect1",.96), height = factor("h","rect1",.9);
  const photoWidth = factor("w","rect2",.21), photoHeight = aspect*factor("h","rect2",.315);
  const cells = stripCells(frame,nodes.length,aspect,Math.max(1,y+height,photoHeight),gap);
  const sizes = Array.from(layout.getElementsByTagNameNS("*","constr"));
  const maxSize = num(sizes.find(c=>c.getAttribute("type")==="primFontSz"),"val",65);
  for (const [i,node] of nodes.entries()) {
    const cell = cells[i];
    const label = diagramBox(cell,x,y,width,height);
    const inset = Math.max(0,cell.width*(photoWidth-x)+cell.height*gap);
    const size = 12700*Math.max(1,Math.min(maxSize,Math.floor(label.height/(12700*1.7))));
    diagramShape(tree,label,"rect",{...diagramPart(node,styles,size,"rect1"),inset});
    const photo = node.parts.find(p=>first(p,"blipFill"));
    if (photo) diagramShape(tree,diagramBox(cell,0,0,photoWidth,photoHeight),
      "rect",{id:photo.getAttribute("modelId") || node.id,picture:first(photo,"blipFill")});
  }
}
