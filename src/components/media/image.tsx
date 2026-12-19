import type { Content } from "../../api/scene";
import { useEffect, useId, useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { retainImage, releaseImage } from "../../api/media/image-url";
import { embeddedAssets, readAsset } from "../../api/media/assets";

// Adjacent builds share image URLs. Retire them after the presenter and
// audience have both released their references, including during morphs.
type Picture = { ready?: string; resource: ReturnType<typeof retainImage>; users: number; expiry?: number };
const cache = new Map<string, Picture>();

function useImageSource(src: string) {
  const embedded = embeddedAssets.get(src);
  const [loaded, setLoaded] = useState<{ src:string; url:string | null }>();
  useEffect(() => {
    if (embedded) return;
    let active = true;
    const picture: Picture = cache.get(src) ?? {resource:readAsset(src).then(retainImage),users:0};
    cache.set(src,picture);
    picture.users++;
    clearTimeout(picture.expiry);
    picture.resource.then(({ url }) => {
      picture.ready = url;
      if (active) setLoaded({src,url});
    }, () => {
      if (active) setLoaded({src,url:null});
    });
    return () => {
      active = false;
      if (!--picture.users) picture.expiry = window.setTimeout(() => {
        cache.delete(src);
        void picture.resource.then(releaseImage, () => {});
      }, 3000);
    };
  }, [src,embedded]);
  const url = loaded?.src === src ? loaded.url : embedded ?? cache.get(src)?.ready;
  return { url, setLoaded };
}

export function PreloadImage({ src }: { src: string }) {
  const { url } = useImageSource(src);
  useEffect(() => {
    if (!url) return;
    const image = new Image();
    image.src = url;
    void image.decode().catch(() => {});
    return () => image.removeAttribute("src");
  }, [url]);
  return null;
}

type ImageProps = Omit<Extract<Content, {kind:"image"}>, "kind"> & {
  width: number; height: number; fallback?: ReactNode;
};

export function ImageObject({ src, width, height, crop, shear = 0, tile, mirror, transpose, fallback }: ImageProps) {
  const pattern = useId().replace(/:/g, "");
  const { url, setLoaded } = useImageSource(src);
  if (url === null) return fallback ?? <ImageOff data-asset-failed="" x={width/2-12} y={height/2-12} className="text-control-muted" />;
  if (!url) return <g data-asset-pending=""/>;
  // Crop in source coordinates, then orient the visible rectangle.
  const [mx, my] = mirror ?? [];
  const transform = mx || my || transpose
    ? `translate(${mx ? width : 0} ${my ? height : 0}) scale(${mx ? -1 : 1} ${my ? -1 : 1})${transpose ? " matrix(0 1 1 0 0 0)" : ""}`
    : undefined;
  if (transpose) [width, height] = [height, width];
  const w = tile?.enabled ? tile.width : width;
  const h = tile?.enabled ? tile.height : height;
  const image = <image href={url} width={crop ? 1 : w} height={crop ? 1 : h}
    preserveAspectRatio="none" onError={() => setLoaded({src,url:null})} />;
  const [left, top, right, bottom] = crop ?? [0, 0, 0, 0];
  const cell = !crop ? image : <svg width={w} height={h} overflow="hidden" preserveAspectRatio="none"
    viewBox={`${left} ${top} ${1-left-right} ${1-top-bottom}`}>{image}</svg>;
  // A mirrored pair shares a single repeating pattern, even for very small tiles.
  const visible = !tile?.enabled ? cell : <>
    <defs><pattern id={pattern} patternUnits="userSpaceOnUse" x={tile.x} y={tile.y}
      width={tile.flipX ? 2*w : w} height={tile.flipY ? 2*h : h}>
      {cell}
      {tile.flipX && <g transform={`translate(${2*w} 0) scale(-1 1)`}>{cell}</g>}
      {tile.flipY && <g transform={`translate(0 ${2*h}) scale(1 -1)`}>{cell}</g>}
      {tile.flipX && tile.flipY && <g transform={`translate(${2*w} ${2*h}) scale(-1 -1)`}>{cell}</g>}
    </pattern></defs>
    <rect width={width} height={height} fill={`url(#${pattern})`} />
  </>;
  const offset = shear * width;
  const projected = shear && height ? <g transform={`matrix(${1-Math.abs(shear)} 0 ${offset/height} 1 ${Math.max(0,-offset)} 0)`}>
    {visible}
  </g> : visible;
  return transform ? <g transform={transform}>{projected}</g> : projected;
}
