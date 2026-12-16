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
  const [families, setFamilies] = useState<string[]>([]);
  const [error, setError] = useState(false);
  return <Select {...props} label={s.font} options={families} name={font => font}
    search={{ label: s.searchFonts, empty: error ? s.fontError : s.noFonts }}
    onOpen={() => {
      setError(false);
      fontFamilies().then(setFamilies).catch(() => setError(true));
    }}
    render={font => <>
      <span className="truncate">{font}</span>
      <span className="ml-auto shrink-0 text-base" style={{ fontFamily: JSON.stringify(font) }}>{s.cases.normal}</span>
    </>} />;
}
