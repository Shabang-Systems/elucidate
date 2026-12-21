import { useMemo, useState } from "react";
import { parseSvg } from "../../api/media/svg";
import { STRINGS } from "../../assets/strings.js";
import { SourceDialog } from "./source-dialog";

type Props = {
  source?: string;
  width?: number;
  height?: number;
  onSave: (source: string, size: { width: number; height: number }) => void;
  onClose: () => void;
};

export function SvgEditor({ source, width, height, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(source ?? STRINGS.svg.example);
  const svg = useMemo(() => parseSvg(draft), [draft]);
  const w = width ?? svg?.width, h = height ?? svg?.height;
  return (
    <SourceDialog language="svg" source={source} onChange={setDraft} onClose={onClose}
      disabled={!svg} error={!svg && draft.trim() ? STRINGS.svg.error : undefined}
      onSave={() => svg && onSave(svg.source, svg)}>
      {svg && <svg className="size-full" viewBox={`0 0 ${w} ${h}`} aria-label={STRINGS.svg.preview}>
        <image href={svg.href} width={w} height={h} />
      </svg>}
    </SourceDialog>
  );
}
