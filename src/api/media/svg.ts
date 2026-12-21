import DOMPurify from "dompurify";

const namespace = "http://www.w3.org/2000/svg";

function pixelLength(value: string | null) {
  if (!value || !/^\s*(?:\d+\.?\d*|\.\d+)(?:px)?\s*$/i.test(value)) return;
  const n = parseFloat(value);
  return n > 0 && Number.isFinite(n) ? n : undefined;
}

// Keep the SVG in its own image document. Its CSS and IDs are local to the
// drawing, including when multiple instances use the same gradient or mask.
export function parseSvg(input: string) {
  if (!input.trim() || /<!ENTITY\s/i.test(input)) return;
  const parser = new DOMParser();
  let root = parser.parseFromString(input, "image/svg+xml").documentElement;
  if (root.localName !== "svg" || root.querySelector("parsererror")) return;
  if (!root.namespaceURI) {
    const withNamespace = input.replace(/<svg(?=[\s/>])/, `<svg xmlns="${namespace}"`);
    root = parser.parseFromString(withNamespace, "image/svg+xml").documentElement;
  }
  if (!(root instanceof SVGSVGElement) || root.querySelector("parsererror")) return;
  DOMPurify.sanitize(root, {
    IN_PLACE: true,
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ["use"],
    FORBID_TAGS: ["foreignObject", "a", "animate", "animateTransform", "animateMotion", "set"],
  });
  for (const node of root.querySelectorAll("[*|href]")) {
    for (const key of ["href", "xlink:href"]) {
      const ref = node.getAttribute(key)?.trim();
      if (!ref || ref.startsWith("#")) continue;
      if (node.localName === "image" && /^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,/i.test(ref)) continue;
      node.removeAttribute(key);
    }
  }
  const view = root.viewBox.baseVal;
  const w = pixelLength(root.getAttribute("width")), h = pixelLength(root.getAttribute("height"));
  const ratio = view.width > 0 && view.height > 0 ? view.width / view.height : (w ?? 640) / (h ?? 360);
  const width = w ?? (h ? h * ratio : Math.min(640, 360 * ratio));
  const height = h ?? width / ratio;
  const scale = Math.min(1, 1440 / width, 864 / height);
  if (!(width * scale > 0 && height * scale > 0)) return;
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(root);
  if (!root.hasAttribute("viewBox")) root.setAttribute("viewBox", `0 0 ${width} ${height}`);
  root.removeAttribute("width");
  root.removeAttribute("height");
  const href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(serializer.serializeToString(root));
  return { source, href, width: width * scale, height: height * scale };
}
