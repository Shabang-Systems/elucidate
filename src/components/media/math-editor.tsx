import { useMemo, useState } from "react";
import { mathSize } from "../../api/media/math";
import { defaultText } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { SourceDialog } from "./source-dialog";
import { MathObject } from "./math";

const s = STRINGS.equation;
type Props = { source?: string; fill?: string; onSave: (source: string) => void; onClose: () => void };

export function MathEditor({ source, fill = defaultText.fill, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(source ?? s.example);
  const size = useMemo(() => {
    if (!draft.trim()) return null;
    try {
      return mathSize(draft);
    } catch {
      return null;
    }
  }, [draft]);
  return (
    <SourceDialog
      language="math"
      source={source}
      onChange={setDraft}
      onClose={onClose}
      disabled={!size}
      error={draft.trim() && !size ? s.error : undefined}
      onSave={() => onSave(draft)}
    >
      {size && (
        <svg
          className="max-h-[80%] max-w-[90%]"
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
        >
          <MathObject {...size} source={draft} fill={fill} />
        </svg>
      )}
    </SourceDialog>
  );
}
