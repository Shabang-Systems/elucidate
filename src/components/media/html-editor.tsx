import { useState } from "react";
import { STRINGS } from "../../assets/strings.js";
import { sanitizeHtml } from "../../api/media/html";
import { SourceDialog } from "./source-dialog";
import { HtmlObject, type HtmlProps } from "./html";

type Props = Partial<HtmlProps> & {
  onSave: (source: string) => void;
  onClose: () => void;
};

const s = STRINGS.html;

export function HtmlEditor({ source, width = 640, height = 360, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(source ?? s.example);
  const [invalid, setInvalid] = useState<string>();
  return (
    <SourceDialog
      language="html"
      source={source}
      onChange={setDraft}
      onClose={onClose}
      disabled={!draft.trim()}
      error={draft === invalid ? s.error : undefined}
      onSave={() => {
        const clean = sanitizeHtml(draft).trim();
        if (clean) onSave(clean);
        else setInvalid(draft);
      }}
    >
      <svg className="size-full" viewBox={`0 0 ${width} ${height}`}>
        <HtmlObject source={draft} width={width} height={height} />
      </svg>
    </SourceDialog>
  );
}
