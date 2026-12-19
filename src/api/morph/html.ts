// Measure both endpoints in their own viewport. IDs survive reparenting,
// text survives reordering, and structural paths handle edited labels.
const animatedPaint = [
  "backgroundColor",
  "color",
  "borderColor",
  "borderRadius",
  "boxShadow",
  "opacity",
  "filter",
  "outlineColor",
  "textShadow",
] as const;

// Web Animations paint is absent from HTML serialization. Include the
// projected box and resolved paint in both stills and recorded frames.
export function projectedStyles(doc: Document) {
  const styles: [number,string][] = [];
  doc.body.querySelectorAll<HTMLElement>("*").forEach((element, i) => {
    if (!element.getAnimations().length) return;
    const computed = doc.defaultView!.getComputedStyle(element);
    const copy = doc.createElement("div").style;
    copy.cssText = element.style.cssText;
    for (const key of animatedPaint) copy[key] = computed[key];
    styles.push([i, copy.cssText]);
  });
  return styles;
}

function layout(doc: Document) {
  const entries = new Map<
    HTMLElement,
    { path: string; key: string; text: string; rect: DOMRect; style: Keyframe }
  >();
  const win = doc.defaultView!;
  for (const node of doc.body.querySelectorAll<HTMLElement>("*")) {
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const parent = node.parentElement!;
    const path =
      (entries.get(parent)?.path ?? "") +
      "/" +
      node.tagName +
      ":" +
      Array.prototype.indexOf.call(parent.children, node);
    const key = node.dataset.layoutId || node.id || "";
    const text = node.childElementCount ? "" : node.textContent?.trim() || "";
    const css = win.getComputedStyle(node);
    const style = Object.fromEntries(animatedPaint.map((k) => [k, css[k]]));
    entries.set(node, { path, key, text, rect, style });
  }
  return entries;
}

type Layout = ReturnType<typeof layout>;

function project(start: Layout, end: Layout, matches: Map<HTMLElement, HTMLElement>, reverse: boolean) {
  const offsets = new Map<HTMLElement, DOMMatrix>();
  const viewport = start.keys().next().value?.ownerDocument.defaultView;
  const other = end.keys().next().value?.ownerDocument.defaultView;
  const animations: { seek: (progress: number) => void; cancel: () => void }[] = [];
  if (!viewport || !other) return animations;
  const root = new DOMMatrix();
  const dx = other.innerWidth / viewport.innerWidth - 1;
  const dy = other.innerHeight / viewport.innerHeight - 1;
  for (const [node, a] of start) {
    const target = matches.get(node);
    const b = target && end.get(target);
    if (!b) continue;
    let parent = node.parentElement;
    while (parent && !offsets.has(parent)) parent = parent.parentElement;
    const inherited = (parent && offsets.get(parent)) || root;
    const projection = new DOMMatrix();
    offsets.set(node, projection);
    // Let the box and its paint travel continuously, but never print two
    // different labels over one another while their boxes coincide.
    const frames = reverse ? [b.style, a.style] : [a.style, b.style];
    if (a.text && b.text && a.text !== b.text) {
      const hidden = { color: "transparent", textShadow: "none" };
      const edge = reverse ? 0 : 1;
      frames[edge] = { ...frames[edge], ...hidden };
      frames.splice(1, 0, { ...hidden, offset: 0.5 });
    }
    const motion = node.animate(frames, {
      duration: 1000,
      fill: "both",
    });
    motion.pause();
    const original = node.style.cssText;
    // Seeking the projection must take effect on this frame.
    node.style.setProperty("transition", "none", "important");
    // Each projection maps an endpoint's viewport to the current pose.
    // Undo the parent's projection before applying the child's local offset.
    animations.push({
      seek(progress) {
        motion.currentTime = progress * 1000;
        const t = reverse ? 1 - progress : progress;
        projection.a = 1 + t * (b.rect.width / a.rect.width - 1);
        projection.d = 1 + t * (b.rect.height / a.rect.height - 1);
        projection.e = t * (b.rect.x - a.rect.x) + (1 - projection.a) * a.rect.x;
        projection.f = t * (b.rect.y - a.rect.y) + (1 - projection.d) * a.rect.y;
        root.a = 1 + t * dx;
        root.d = 1 + t * dy;
        const local = inherited.inverse().multiply(projection);
        node.style.transformOrigin = "0 0";
        node.style.translate = `${local.e + (local.a - 1) * a.rect.x}px ${local.f + (local.d - 1) * a.rect.y}px`;
        node.style.scale = `${local.a} ${local.d}`;
      },
      cancel() {
        motion.cancel();
        node.style.cssText = original;
      },
    });
  }
  return animations;
}

export function htmlMotion(source: Document, target: Document) {
  const a = layout(source),
    b = layout(target);
  const forward = new Map<HTMLElement, HTMLElement>(),
    backward = new Map<HTMLElement, HTMLElement>();
  for (const field of ["key", "text", "path"] as const) {
    const candidates = new Map<string, HTMLElement[]>();
    for (const [node, entry] of b) {
      if (backward.has(node) || !entry[field] || (field !== "key" && entry.key)) continue;
      const group = candidates.get(entry[field]) ?? [];
      group.push(node);
      candidates.set(entry[field], group);
    }
    for (const [node, entry] of a) {
      if (forward.has(node) || (field !== "key" && entry.key)) continue;
      const match = candidates.get(entry[field])?.shift();
      if (!match) continue;
      forward.set(node, match);
      backward.set(match, node);
    }
  }
  return [...project(a, b, forward, false), ...project(b, a, backward, true)];
}
