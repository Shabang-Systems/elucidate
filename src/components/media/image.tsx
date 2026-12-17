import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { readAsset } from "../../api/media/assets";

export function ImageObject({ src, width, height }: { src: string; width: number; height: number }) {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    let active = true,
      link: string | undefined;
    setUrl(undefined);
    readAsset(src)
      .then((blob) => {
        if (active) setUrl((link = URL.createObjectURL(blob)));
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [src]);
  if (url === null) return <ImageOff data-asset-failed="" x={width / 2 - 12} y={height / 2 - 12} className="text-control-muted" />;
  return url ? (
    <image href={url} width={width} height={height} preserveAspectRatio="none" onError={() => setUrl(null)} />
  ) : <g data-asset-pending=""/>;
}
