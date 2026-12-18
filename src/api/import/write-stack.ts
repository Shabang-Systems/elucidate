import type { Addresses } from "./original";
import { child, first } from "./xml";

// A single shape can own a label, several contours or an entire table.
// Preserve it only if these members still form one uninterrupted run.
export function shapeStack(children: string[], addresses: Addresses) {
  const shapes = new Map<string,string[]>();
  let previous: string | undefined;
  for (const id of children) {
    const address = addresses[id];
    if (!address || address.inherited) { previous = undefined; continue; }
    const shape = address.shape;
    if (!shape || (previous !== shape && shapes.has(shape))) return;
    if (!shapes.has(shape)) shapes.set(shape,[]);
    shapes.get(shape)!.push(id);
    previous = shape;
  }
  return shapes;
}

export type StackPatch = { order: Map<string,number>; removed: Set<string> };

// Sort complete sibling subtrees. The returned leaf order lets the caller
// reject a requested interleaving that would require breaking a native group.
export function writeStack(tree: Element, stack: StackPatch): string[] | undefined {
  const slots: { shape: Element; ids: string[] }[] = [];
  for (const shape of Array.from(tree.children)) {
    if (!["grpSp","sp","pic","graphicFrame","cxnSp","AlternateContent"].includes(shape.localName)) continue;
    const branch = shape.localName === "AlternateContent" ? child(shape,"Choice") ?? child(shape,"Fallback") : shape;
    if (!branch) continue;
    if (branch !== shape || shape.localName === "grpSp") {
      const ids = writeStack(branch,stack);
      if (!ids) return;
      if (ids.length) slots.push({shape,ids});
      // Retain the original hierarchy only while each edited group has members.
      if (shape.localName === "grpSp" && !ids.length && !Array.from(shape.children).some(node =>
        !["nvGrpSpPr","grpSpPr","extLst"].includes(node.localName))) return;
      continue;
    }
    const id = first(shape,"cNvPr")?.getAttribute("id");
    if (!id) continue;
    if (stack.removed.has(id)) {
      // A fallback branch would resurrect the deleted shape in older players.
      if (shape.closest("AlternateContent")) continue;
      shape.remove();
      stack.removed.delete(id);
    } else if (stack.order.has(id)) slots.push({shape,ids:[id]});
  }
  const sorted = slots.slice().sort((a,b) => stack.order.get(a.ids[0])! - stack.order.get(b.ids[0])!);
  // Leave unknown elements, hidden placeholders and extensions in their slots.
  if (sorted.some((entry,i) => entry !== slots[i])) {
    const positions = slots.map(({shape}) => {
      const position = tree.ownerDocument.createComment("");
      shape.replaceWith(position);
      return position;
    });
    positions.forEach((position,i) => position.replaceWith(sorted[i].shape));
  }
  return sorted.flatMap(entry => entry.ids);
}
