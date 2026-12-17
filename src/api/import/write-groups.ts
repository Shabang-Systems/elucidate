import { STRINGS } from "../../assets/strings.js";
import { groupBounds } from "../pivot";
import { presentationNode as add } from "./insert-shape";
import { property } from "./write-paint";
import type { Insertion } from "./write-slide";
import { child } from "./xml";

// PowerPoint stacks a group as a single unit. Keep interleaved members
// individually editable rather than moving unrelated layers across them.
export function groupSpans(insertions: Insertion[]) {
  const spans = new Map<string, { start: number; members: Insertion["item"][] }>();
  const split = new Set<string>();
  for (const [index, { item }] of insertions.entries()) {
    for (const key of item.groups ?? []) {
      const span = spans.get(key) ?? { start: index, members: [] };
      span.members.push(item);
      spans.set(key, span);
      if (span.start + span.members.length !== index + 1 ||
          insertions[span.start].before !== insertions[index].before) split.add(key);
    }
  }
  for (const key of split) spans.delete(key);
  return spans;
}

export function insertGroup(tree: Element, members: Insertion["item"][], id: number, scale: number, before?: Element) {
  const group = add(tree, "grpSp");
  tree.insertBefore(group, before ?? child(tree, "extLst") ?? null);
  const nv = add(group, "nvGrpSpPr");
  add(nv, "cNvPr", { id, name: STRINGS.animation.group + " " + id });
  add(nv, "cNvGrpSpPr");
  add(nv, "nvPr");
  const box = groupBounds(members)!;
  const transform = property(add(group, "grpSpPr"), "xfrm", []);
  // Equal child and parent mappings leave each member in slide space.
  const order: string[] = [];
  for (const [off, ext] of [["off", "ext"], ["chOff", "chExt"]]) {
    const origin = property(transform, off, order);
    order.push(off);
    const size = property(transform, ext, order);
    order.push(ext);
    origin.setAttribute("x", String(Math.round(box.x / scale)));
    origin.setAttribute("y", String(Math.round(box.y / scale)));
    size.setAttribute("cx", String(Math.max(1, Math.round(box.width / scale))));
    size.setAttribute("cy", String(Math.max(1, Math.round(box.height / scale))));
  }
  return group;
}
