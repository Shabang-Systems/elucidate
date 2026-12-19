import { expandPageField, pageField, pageNumbers } from "../page-number";
import type { Scene } from "../scene";
import { child } from "./xml";

// A native slide number counts physical pages. For a branch or a build
// whose number differs, keep the displayed route number as editable text.
export function pageInsertion(deck: Scene, key: string, item: Scene["objects"][string], page: number) {
  const source = deck.objects[key]?.content;
  if (source?.kind !== "text" || !source.text.includes(pageField) || item.content.kind !== "text") return { item };
  const number = item.parent ? pageNumbers(deck).get(item.parent) : null;
  const text = source.text.split(pageField).join(String(number || "\u00a0"));
  if (item.content.text !== source.text && item.content.text !== text) return { item };
  return { item: expandPageField(item, number), pageNumber: source.text === pageField && number === page };
}

export function writePageField(paragraph: Element | undefined, original?: Element) {
  const run = child(paragraph, "r");
  if (!paragraph || !run || run.nextElementSibling?.localName === "r") return false;
  const field = original ?? paragraph.ownerDocument.createElementNS(run.namespaceURI, "a:fld");
  if (!original) field.setAttribute("id", "{" + crypto.randomUUID().toUpperCase() + "}");
  field.setAttribute("type", "slidenum");
  field.replaceChildren(...Array.from(run.children));
  run.replaceWith(field);
  return true;
}
