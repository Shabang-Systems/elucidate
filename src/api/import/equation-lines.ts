// A one-sided alignment is a stack of Office paragraphs. Genuine matrices
// and equations aligned around a shared operator need their cell structure.
export function equationLines(root: Element) {
  const parts = Array.from(root.children);
  const table = parts.length === 1 && parts[0].localName === "mtable" ? parts[0] : undefined;
  if (table?.getAttribute("columnalign") === "right left") {
    const rows = Array.from(table.children);
    for (const side of [1, 0]) {
      if (rows.length > 1 && rows.every(row => row.children.length === 2 && !row.children[1-side].children.length)) {
        return { align: side ? "l" : "r", lines: rows.map(row => Array.from(row.children[side].children)) };
      }
    }
  }
  return { align: "ctr", lines: [parts] };
}

// Only lift unambiguous text outside Office Math. Style wrappers, colors
// and mathematical operators must remain part of the editable expression.
export function equationLabel(element: Element) {
  if (element.hasAttribute("mathcolor")) return;
  if (element.localName === "mtext" && element.getAttribute("mathvariant") === "sans-serif") {
    return { text: (element.textContent ?? "").replace(/\u00a0/g, " "), bold: false };
  }
  if (element.localName !== "mrow" || !element.children.length) return;
  let text = "";
  for (const part of Array.from(element.children)) {
    if (part.hasAttribute("mathcolor")) return;
    if (part.localName === "mtext" && part.textContent === "\u00a0") text += " ";
    else if (part.getAttribute("mathvariant") === "bold-sans-serif" && !part.children.length) text += part.textContent;
    else return;
  }
  if (/^[\w :.,-]+$/.test(text) && text.trim()) return { text, bold: true };
}
