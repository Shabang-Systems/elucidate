import { HtmlEditor } from "../../components/media/html-editor";
import { MathEditor } from "../../components/media/math-editor";
import { useAppSelector } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import type { useMedia } from "./useMedia";

export function MediaDialogs({ media }: { media: ReturnType<typeof useMedia> }) {
  const original = useAppSelector(state => media.editor?.id ? state.slides.objects[media.editor.id] : undefined);
  return <>
    <input hidden ref={media.input} type="file" multiple aria-label={STRINGS.media.title}
      onChange={event => void media.importFiles(Array.from(event.currentTarget.files ?? []))} />
    {media.editor?.kind === "html" && <HtmlEditor source={media.editor.source} width={original?.width} height={original?.height}
      onSave={media.save} onClose={() => media.open(undefined)} />}
    {media.editor?.kind === "math" && <MathEditor source={media.editor.source} fill={original?.style?.fill}
      onSave={media.save} onClose={() => media.open(undefined)} />}
    {media.status && <button role="status" onClick={() => media.setStatus("")}
      className="absolute top-10 left-1/2 -translate-x-1/2 rounded-lg border border-tray-edge bg-tray px-3 py-2 text-xs shadow-tray">{media.status}</button>}
  </>;
}
