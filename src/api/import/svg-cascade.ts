// Match static selectors on an isolated copy. Never install the drawing's
// stylesheet in the editor, or use the editor's CSS to measure the drawing.
type Rule = { selector: string; rank: number; body: string };

export function svgRules(css: string) {
  const rules: Rule[] = [];
  if (css.length > 512 * 1024) return;
  const text = css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, " ").trim();
  const block = /([^{}]+)\{([^{}]*)\}\s*/y;
  while (block.lastIndex < text.length) {
    const match = block.exec(text);
    if (!match) return;
    for (const raw of match[1].split(",")) {
      const selector = raw.trim();
      if (!selector || selector.length > 256 || rules.length >= 4096) return;
      const parts = selector.split(/\s*>\s*|\s+/);
      if (parts.length > 6 || parts.some(part =>
        !part || !/^(?:[a-zA-Z][\w-]*|\*)?(?:[.#][a-zA-Z_][\w-]*)*$/.test(part))) return;
      // At most 128 classes fit in a selector. Each ID must outweigh all
      // classes together, and a class outweighs every element name.
      const ids = selector.split("#").length - 1, classes = selector.split(".").length - 1;
      const tags = parts.filter(part => /^[a-zA-Z]/.test(part)).length;
      rules.push({ selector, rank: ids*65536 + classes*256 + tags, body: match[2] });
    }
  }
  return rules;
}

// Blocks arrive from least to most specific, with inline paint last.
// Keep important declarations above all normal declarations, even inline.
export function svgDeclarations(blocks: string[]) {
  const normal = new Map<string,string>(), important = new Map<string,string>();
  for (const block of blocks) {
    for (const rule of block.split(";")) {
      if (!rule.trim()) continue;
      const colon = rule.indexOf(":");
      if (colon < 1) return;
      const key = rule.slice(0, colon).trim().toLowerCase();
      const raw = rule.slice(colon + 1).trim();
      const value = raw.replace(/!\s*important$/i, "").trim();
      if (!/^[a-z-]+$/.test(key) || !value || /[!;{}\\]/.test(value)) return;
      if (/url\s*\(/i.test(value) && !/^url\(\s*(['"]?)#[\w.-]+\1\s*\)$/i.test(value)) return;
      (value === raw ? normal : important).set(key, value);
    }
  }
  return new Map([...normal, ...important]);
}

export function styledSvg(root: Element) {
  const source = root.ownerDocument;
  for (const child of source.childNodes) {
    if (child.nodeName === "xml-stylesheet") return;
  }
  const sheets = root.getElementsByTagNameNS("*", "style");
  if (!sheets.length && !source.querySelector('[style*="!"]')) return root;
  const rules: Rule[] = [];
  for (const sheet of sheets) {
    if (sheet.children.length || !["","all"].includes(sheet.getAttribute("media")?.trim() ?? "") ||
        (sheet.getAttribute("type") ?? "text/css").toLowerCase() !== "text/css") return;
    const parsed = svgRules(sheet.textContent ?? "");
    if (!parsed || rules.length + parsed.length > 4096) return;
    rules.push(...parsed);
  }
  // Bound both selector scans and the amount of paint expanded by a rule
  // like * on a picture with thousands of shapes.
  if (rules.length * source.getElementsByTagName("*").length > 4 * 1024 * 1024) return;
  const doc = source.cloneNode(true) as Document;
  const matched = new Map<Element,string[]>();
  let remaining = 4 * 1024 * 1024;
  for (const { selector, body } of rules.sort((a,b) => a.rank - b.rank)) {
    for (const node of doc.querySelectorAll(selector)) {
      if ((remaining -= body.length + 1) < 0) return;
      const blocks = matched.get(node) ?? [];
      blocks.push(body);
      matched.set(node, blocks);
    }
  }
  for (const node of doc.querySelectorAll("[style]")) {
    matched.set(node, [...(matched.get(node) ?? []), node.getAttribute("style")!]);
  }
  for (const sheet of Array.from(doc.getElementsByTagNameNS("*", "style"))) sheet.remove();
  for (const [node, blocks] of matched) {
    const paint = svgDeclarations(blocks);
    if (!paint) return;
    // The ordinary shape, text and gradient readers validate these values.
    node.setAttribute("style", Array.from(paint, ([key,value]) => key + ":" + value).join(";"));
  }
  return doc.documentElement;
}
