import { createNextState } from "@reduxjs/toolkit";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { inheritVisibility } from "../api/cels/pose-tracks";
import { previewScene } from "../api/cels/preview";
import { selectIndex, selectOwner } from "../api/cels/studio";
import { subtree } from "../api/frame";
import { useDocumentFonts } from "../api/media/document-fonts";
import { emptyScene, type Scene } from "../api/scene";
import { savedStyle } from "../api/selection-style";
import { useAppSelector } from "../api/store";
import { fitTemplateText, templatePdfFont } from "../api/template-text";
import { applyTemplate, type Library, withTemplateFont } from "../api/templates";
import { sceneItems } from "../views/Editor/layout";
import { useLayoutPreview } from "../views/Editor/useForecast";
import Artwork from "./scene";
import { measureAutoText, measureTextHeight } from "./text-metrics";

type Template = Library["templates"][number];

export function templateSize(target: Scene["objects"][string], template: Template) {
  if (target?.content.kind !== "text" || !target.content.autoSize || target.frame) return;
  const source = template.objects.find(([key]) => key === template.root)?.[1];
  if (source?.content.kind !== "text") return;
  return measureAutoText(target, fitTemplateText(savedStyle(source), source.content.text, target.content.text));
}

export function TemplatePreview({ id, template }: { id: string; template: Template }) {
  const surface = useRef<SVGSVGElement>(null);
  const [nearby, mount] = useState(false);
  useLayoutEffect(() => {
    const node = surface.current!;
    const observer = new IntersectionObserver(([entry]) => mount(entry.isIntersecting),
      { root: node.closest('[role="listbox"]'), rootMargin: "240px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const scene = useAppSelector(state => state.slides);
  const keyed = useAppSelector(state => state.studio.enabled);
  const owner = useAppSelector(selectOwner);
  const at = useAppSelector(selectIndex);
  const fonts = useDocumentFonts();
  const frame = useMemo(() => {
    if (!nearby || template.kind !== "frame") return;
    const edit = { type: "applyTemplate", id, name: template.name } as const;
    return keyed && owner ? { type: "pose" as const, owner, index: at, edit } : edit;
  }, [nearby, template, id, keyed, owner, at]);
  const layout = useLayoutPreview(frame);
  const items = useMemo(() => {
    if (!nearby) return;
    if (layout) return sceneItems({ ...layout, slides: scene.slides }, scene);
    if (template.slide) {
      const page = { ...emptyScene, order: [id], slides: { [id]: { ...scene.slides[id], children: [] } } };
      const applied = createNextState(page, draft => applyTemplate(draft, id, template, keyed));
      const opening = previewScene(applied, { owner: id, index: 0 });
      return sceneItems(inheritVisibility(opening), scene);
    }
    const active = withTemplateFont(template, templatePdfFont(template));
    const size = templateSize(scene.objects[id], active);
    const pose = createNextState(scene, draft => applyTemplate(draft, id, active, keyed, size));
    const ids = subtree(pose, [id]);
    const preview = sceneItems({ ...pose, order: pose.slides[id] ? [id] : [],
      objectOrder: pose.objectOrder.filter(key => ids.has(key)) }, scene);
    // An oversized text box can have several empty lines worth of space.
    // Preserve its wrapping width, but only preview the occupied lines.
    const item = preview[0];
    if (preview.length === 1 && item.content?.kind === "text" && item.style?.typography && !item.style.background) {
      const height = measureTextHeight(item.content.text, item.width, item.style.typography);
      return [{ ...item, height }];
    }
    return preview;
  }, [nearby, scene, template, fonts, id, keyed, layout]);

  const page = items?.find(item => item.kind === "slide");
  useLayoutEffect(() => {
    const node = surface.current!;
    const group = node.querySelector("g");
    if (!group || !items?.length) return;
    // Keep the slide's actual crop. For objects, follow rendered bounds as
    // fonts load, text wraps or frame layout changes the children.
    if (page) return;
    // SVG bounds omit strokes, markers and the blur beyond a shadow.
    const pad = items.reduce((max, item) => {
      if (!item.content) return max;
      const paint = savedStyle({ content: item.content, style: item.style });
      const caps = [paint.startCap, paint.endCap].some(cap => cap && cap !== "round" && cap !== "flat");
      const blur = paint.effect && ["blur", "shadow", "glow"].includes(paint.effect) ? paint.blur ?? 12 : 0;
      return Math.max(max, paint.strokeWidth * (caps ? 4 : 1) + blur * 3);
    }, 1);
    const fit = () => {
      const { x, y, width, height } = group.getBBox();
      node.setAttribute("viewBox", [x-pad, y-pad, width+2*pad, height+2*pad].join(" "));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(group);
    return () => observer.disconnect();
  }, [items, page]);
  const bounds = page && `${page.x} ${page.y} ${page.width} ${page.height}`;
  const artwork = items && <Artwork items={items} zoom={1} ghost />;
  return <svg ref={surface} aria-hidden className={`pointer-events-none h-auto w-full min-h-5 ${template.slide ? "max-h-[42dvh]" : "max-h-[min(10rem,40dvh)]"}`} preserveAspectRatio="xMidYMid meet" viewBox={bounds}>
    {page ? <svg x={page.x} y={page.y} width={page.width} height={page.height} overflow="hidden" viewBox={bounds}>
      {artwork}
    </svg> : <g>{artwork}</g>}
  </svg>;
}
