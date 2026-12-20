import { renderedFont } from "../../api/media/font-family";
import { fontName, fontStack, useDocumentFonts } from "../../api/media/document-fonts";
import { useState } from "react";
import { fontFamilies } from "../../api/fonts";
import { STRINGS } from "../../assets/strings.js";
import { Select } from "./select";

type Props = {
  value: string;
  marker?: boolean;
  keep?: string;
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
  const name = (font: string) => {
    if (!font) return props.keep ?? s.followText;
    const family = fontName(font);
    const local = renderedFont(font);
    return local === font || local === family ? family : s.fontFallback(family, local);
  };
  const value = props.value.replace(/^system:/, "");
  const options = [...embedded.keys(), ...families];
  const requested = value.startsWith("fallback:") && renderedFont(value) === fontName(value) ? fontName(value) : value;
  if (requested.startsWith("fallback:")) options.unshift(requested);
  if (props.marker || props.keep) options.unshift("");
  return <Select {...props} value={requested} label={props.marker ? s.bulletFont : s.font} options={options}
    name={name}
    search={{ label: s.searchFonts, empty: error ? s.fontError : s.noFonts }}
    onOpen={() => {
      setError(false);
      fontFamilies().then(setFamilies).catch(() => setError(true));
    }}
    render={font => !font ? name(font) : <>
      <span className="truncate">{name(font)}</span>
      {embedded.has(font) && <span className="text-[10px] font-medium text-control-muted">{font.startsWith("font:") ? s.deckFont : STRINGS.media.pdf}</span>}
      <span className="ml-auto shrink-0 text-base" style={{ fontFamily: fontStack(font) }}>{s.cases.normal}</span>
    </>} />;
}
