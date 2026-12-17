import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Camera } from "../../api/slides";
import type { Item } from "../../components/scene";
import { visibleArtwork, type indexArtwork } from "./visibility";

// Reuse one viewport-sized bitmap. During repeated zoom reversals only the
// camera moves. The last settled viewport owns the editable scene.
export function useOverview(index: ReturnType<typeof indexArtwork> | null, images: Map<string,HTMLImageElement>,
  camera: Camera, size: {width:number;height:number}, selected: string[], moving?: ReadonlySet<string>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { x,y,zoom } = camera;
  const [rest, settle] = useState(camera);
  const [covered, cover] = useState(new Set<string>());
  const previous = useRef(performance.now());
  const alpha = useRef(new Map<string,number>());
  useEffect(() => {
    const timer = setTimeout(() => settle({x,y,zoom}),140);
    return () => clearTimeout(timer);
  },[x,y,zoom]);
  // Objects without a cached representation need live culling even in motion.
  const needsLive = index && (index.units.size > images.size);
  const scale = needsLive ? 2 ** (Math.floor(Math.log2(zoom)*6)/6) : rest.zoom;
  const tile = 128 / scale;
  const leftEdge = needsLive ? Math.round(-x / zoom / tile)*tile : -rest.x / scale;
  const topEdge = needsLive ? Math.round(-y / zoom / tile)*tile : -rest.y / scale;
  const region = useMemo(() => {
    if (!index) return;
    const view = visibleArtwork(index, { x:leftEdge, y:topEdge,
      width:size.width/scale, height:size.height/scale }, selected, moving, 1.5*tile,scale);
    const visible = new Set(view.items.map(o => o.id));
    const reduced = new Set<string>();
    const pages: Item[] = [];
    for (const page of index.items) {
      if (page.kind !== "slide" || !images.has(page.id)) continue;
      pages.push(page);
      if (!visible.has(page.id) || view.thumbnails.has(page.id)) reduced.add(page.id);
    }
    return { reduced,pages,visible,peripheral:view.peripheral };
  },[index,images,leftEdge,topEdge,scale,tile,size,selected,moving]);

  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el || !region) return;
    const ctx = el.getContext("2d")!;
    const pixel = Math.min(2,devicePixelRatio);
    const width = Math.round(size.width*pixel), height = Math.round(size.height*pixel);
    if (el.width !== width || el.height !== height) { el.width = width; el.height = height; }
    let raf = 0;
    const paint = (now:number) => {
      const delta = Math.max(0,Math.min(32, now-previous.current))/100;
      previous.current = now;
      ctx.setTransform(pixel,0,0,pixel,0,0);
      ctx.clearRect(0,0,size.width,size.height);
      let again = false;
      let pending: boolean | undefined;
      for (const page of region.pages) {
        const left = x+page.x*zoom, top = y+page.y*zoom;
        const w = page.width*zoom, h = page.height*zoom;
        const outside = left+w<0 || top+h<0 || left>size.width || top>size.height;
        const target = region.reduced.has(page.id) ? 1 : 0;
        const old = alpha.current.get(page.id) ?? 0;
        if (!outside && !target && old && pending === undefined)
          pending = !!el.previousElementSibling?.querySelector("[data-asset-pending]");
        const value = outside ? target : target ? Math.min(1,old+delta) : pending ? old : Math.max(0,old-delta);
        alpha.current.set(page.id,value);
        if (value !== target) again = true;
        if (outside || !value) continue;
        ctx.globalAlpha = value;
        ctx.drawImage(images.get(page.id)!,left,top,w,h);
      }
      if (again) raf = requestAnimationFrame(paint);
      else if (covered !== region.reduced) cover(region.reduced);
    };
    paint(performance.now());
    return () => cancelAnimationFrame(raf);
  },[region,images,x,y,zoom,size,covered]);

  const live = useMemo(() => index && region && index.items.filter(o => {
    if (o.kind === "slide") return images.has(o.id) || region.visible.has(o.id);
    if (o.parent && images.has(o.parent)) return !region.reduced.has(o.parent) || !covered.has(o.parent);
    return region.visible.has(o.id);
  }),[index,images,region,covered]);
  return {canvas,live,detail:rest.zoom,peripheral:region?.peripheral};
}
