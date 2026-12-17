import type { ImageCrop } from "../../api/scene";
import { useEffect, useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { embeddedAssets, readAsset } from "../../api/media/assets";

// Adjacent builds share image URLs. Retire them after the presenter and
// audience have both released their references, including during morphs.
type Picture = { ready?: string; url: Promise<string>; users: number; expiry?: number };
const cache = new Map<string, Picture>();

function useImageSource(src: string) {
  const embedded = embeddedAssets.get(src);
  const [loaded, setLoaded] = useState<{ src:string; url:string | null }>();
  useEffect(() => {
    if (embedded) return;
    let active = true;
    const picture: Picture = cache.get(src) ?? {url:readAsset(src).then(blob => URL.createObjectURL(blob)),users:0};
    cache.set(src,picture);
    picture.users++;
    clearTimeout(picture.expiry);
    picture.url.then(url => {
      picture.ready = url;
      if (active) setLoaded({src,url});
    }, () => {
      if (active) setLoaded({src,url:null});
    });
    return () => {
      active = false;
      if (!--picture.users) picture.expiry = window.setTimeout(() => {
        cache.delete(src);
        void picture.url.then(url => URL.revokeObjectURL(url), () => {});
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

export function ImageObject({ src, width, height, crop, fallback }: { src: string; crop?: ImageCrop; width: number; height: number; fallback?: ReactNode }) {
  const { url, setLoaded } = useImageSource(src);
  if (url === null) return fallback ?? <ImageOff data-asset-failed="" x={width/2-12} y={height/2-12} className="text-control-muted" />;
  if (!url) return <g data-asset-pending=""/>;
  const image = <image href={url} width={crop ? 1 : width} height={crop ? 1 : height}
    preserveAspectRatio="none" onError={() => setLoaded({src,url:null})} />;
  if (!crop) return image;
  const [left, top, right, bottom] = crop;
  return <svg width={width} height={height} overflow="hidden" preserveAspectRatio="none"
    viewBox={`${left} ${top} ${1-left-right} ${1-top-bottom}`}>{image}</svg>;
}
