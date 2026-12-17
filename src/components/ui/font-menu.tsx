import { fontName, fontStack, useDocumentFonts } from "../../api/media/document-fonts";
import { useState } from "react";
import { fontFamilies } from "../../api/fonts";
import { STRINGS } from "../../assets/strings.js";
import { Select } from "./select";

type Props = {
  value: string;
  mixed?: boolean;
  onPreview: (font: string) => void;
  onCancel: () => void;
  onChange: (font: string) => void;
};

const s = STRINGS.properties;

export function FontMenu(props: Props) {
  const embedded = useDocumentFonts();
  const [families, setFamilies] = useState<string[]>([]);
  const [error, setError] = useState(false);
  return <Select {...props} value={props.value.replace(/^system:/, "")} label={s.font} options={[...embedded.keys(), ...families]}
    name={fontName}
    search={{ label: s.searchFonts, empty: error ? s.fontError : s.noFonts }}
    onOpen={() => {
      setError(false);
      fontFamilies().then(setFamilies).catch(() => setError(true));
    }}
    render={font => <>
      <span className="truncate">{fontName(font)}</span>
      {embedded.has(font) && <span className="text-[10px] font-medium text-control-muted">{STRINGS.media.pdf}</span>}
      <span className="ml-auto shrink-0 text-base" style={{ fontFamily: fontStack(font) }}>{s.cases.normal}</span>
    </>} />;
}
