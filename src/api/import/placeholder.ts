import { first, num } from "./xml";

// A slide points into its layout by index. The layout then inherits the
// master placeholder for its role, whose index can be different.
export function placeholderChain(node: Element, layout: Element, master: Element) {
  const chain = [node];
  const slot = first(node, "ph");
  if (!slot) return chain;
  const index = num(slot, "idx");
  const template = Array.from(layout.getElementsByTagNameNS("*", "sp")).find(shape => {
    const ph = first(shape, "ph");
    return ph && num(ph, "idx") === index;
  });
  if (template) chain.push(template);
  const role = slot.getAttribute("type") ?? first(template, "ph")?.getAttribute("type") ?? "obj";
  const title = role === "title" || role === "ctrTitle";
  const body = ["body", "obj", "subTitle"].includes(role);
  const masterRole = title ? "title" : body ? "body" : role;
  const source = Array.from(master.getElementsByTagNameNS("*", "sp")).find(shape =>
    first(shape, "ph")?.getAttribute("type") === masterRole);
  if (source) chain.push(source);
  const style = first(master, title ? "titleStyle" : body ? "bodyStyle" : "otherStyle");
  if (style) chain.push(style);
  return chain;
}
