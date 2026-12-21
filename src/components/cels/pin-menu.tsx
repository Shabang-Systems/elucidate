import { shadowDefaults } from "../../api/shadow";
import { hasJoins } from "../../api/selection-style";
import { labelFor } from "../../api/cels/handles";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { useCel } from "./use-cel";

export function PinMenu({ id }: { id: string }) {
  const { data, owner, link, id: start, modify } = useCel();
  const item = useAppSelector(state => state.slides.objects[id]);
  const zoom = useAppSelector(state => state.slides.viewport.zoom);
  if (!item || link || !owner) return null;
  const { content } = item;
  const paths = ["x", "y", "width", "height", "rotation", "opacity", "style.fill", "style.stroke", "style.strokeWidth"];
  if (hasJoins(item)) paths.push("style.strokeJoin", "style.miterLimit");
  if (["rectangle", "text", "image", "html", "svg"].includes(content.kind)) paths.push("style.radius");
  const effect = item.style?.effect;
  if (effect === "repeat") paths.push("style.repeatCount", "style.repeatX", "style.repeatY");
  else if (effect && effect !== "none") paths.push("style.blur");
  if (effect === "shadow" || effect === "glow") paths.push("style.effectColor");
  if (effect === "shadow") paths.push(...Object.keys(shadowDefaults).map(key => "style." + key));
  if (effect === "glass") paths.push("style.depth");
  if (content.kind === "text") {
    paths.push("content.text", "style.background", ...["font", "fontWeight", "fontWidth", "size", "face", "lineHeight", "letterSpacing", "align", "vertical",
      "casing", "bullet", "bulletGap", "bulletAlign", "bulletFont", "underline", "strikethrough", "kerning"].map(k => "style.typography." + k));
  }
  if (content.kind === "circle") paths.push("content.arc.start", "content.arc.sweep", "content.arc.ratio");
  if (content.kind === "frame") paths.push(...["direction", "justify", "align", "wrap", "clip", "gapX", "gapY", "padding", "radius"]
    .map(k => "content.layout." + k));
  if (item.sizing) paths.push("sizing.width", "sizing.height", "sizing.margin", "sizing.weight", "sizing.basisWidth", "sizing.basisHeight");
  if (content.kind === "path") {
    if (!content.closed) paths.push("style.startCap", "style.endCap");
    content.nodes.forEach((node, i) => {
      for (const prefix of ["", ...(node.handle ? ["handle."] : []), ...(node.incoming ? ["incoming."] : [])]) {
        for (const axis of ["x", "y"]) paths.push("content.nodes." + i + "." + prefix + axis);
      }
    });
  }
  const pins = data.handles.filter(p => p.owner === owner && p.object === id);
  return <select aria-label={STRINGS.animation.pinField} value="" className="control min-w-0 cursor-pointer" onChange={event => {
    const property = event.target.value;
    const existing = pins.find(p => p.property === property);
    if (existing) {
      document.querySelector('[data-attachment="' + CSS.escape(existing.id) + '"] foreignObject')
        ?.animate([{opacity:.35}, {opacity:1}], {duration:350});
      return;
    }
    const x = item.width + 18/zoom;
    let y = 20/zoom;
    while (pins.some(p => Math.abs(p.x-x)*zoom < 174 && Math.abs(p.y-y)*zoom < 42)) y += 46/zoom;
    modify(a => { a.handles.push({ id:crypto.randomUUID(), owner, object:id, property, start, x, y }); });
  }}>
    <option disabled value="">{STRINGS.animation.pinField}</option>
    {paths.map(path => <option value={path} key={path}>{pins.some(p => p.property === path) && "✓ "}{labelFor(path)}</option>)}
  </select>;
}
