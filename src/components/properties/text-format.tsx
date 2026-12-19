import { Bold, Italic, Strikethrough, Underline } from "lucide-react";
import { useEffect, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { useAppSelector } from "../../api/store";
import type { Typography } from "../../api/style";
import type { StylePatch } from "../../api/selection-style";
import { clearOverrides, hasFormat, toggleFormat, type TextFormat } from "../../api/text-format";
import { STRINGS } from "../../assets/strings.js";
import { shortcutLabel, SHORTCUTS } from "../../shotcuts.js";
import { Segments } from "../ui/segments";
import { formatSelection } from "../inline-editor";

const keys = SHORTCUTS.components.textFormat;
const commands = Object.keys(keys) as (keyof typeof keys)[];
const s = STRINGS.properties;
const formats = [
  ["bold", Bold, s.faces.bold], ["italic", Italic, s.faces.italic],
  ["underline", Underline, s.underline], ["strikethrough", Strikethrough, s.strikethrough],
  ["kerning", null, s.kerning],
] as const;

type Props = { types: Typography[]; update: (patch: StylePatch) => void };

export function TextFormatFields({ types, update }: Props) {
  const editing = useAppSelector(state => state.slides.viewport.selection.editing);
  const blocked = useAppSelector(state => !!state.slides.storageIssue || !!state.focus.gesture);
  const [inline, setInline] = useState<Typography>();
  useEffect(() => {
    if (!editing) return;
    const sync = (event: Event) => setInline((event as CustomEvent<Typography | undefined>).detail);
    document.addEventListener("elucidate:text-format", sync);
    return () => document.removeEventListener("elucidate:text-format", sync);
  }, [editing]);

  const pressed = (format: TextFormat) => editing && inline ? hasFormat(inline, format) :
    types.every(type => hasFormat(type, format));
  const apply = (command: keyof typeof keys | TextFormat) => {
    if (command === "left" || command === "center" || command === "right") {
      update({ typography: { align: command } });
      return;
    }
    if (editing && formatSelection(editing, command)) return;
    const on = !pressed(command);
    update({ typography: type => ({ ...toggleFormat(type, command, on), ...clearOverrides(type, command) }) });
  };

  useHotkeys(Object.values(keys), (event, binding) => {
    if (event.defaultPrevented || event.isComposing || blocked) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.role === "textbox") &&
        !target.closest("[data-object]")) return;
    const command = commands.find(key => keys[key] === binding.hotkey);
    if (!command) return;
    event.preventDefault();
    if (!event.repeat) apply(command);
  }, { useKey: true, enableOnContentEditable: true, enableOnFormTags: ["textbox"] });

  const casing = editing && inline ? inline.casing : types[0]?.casing ?? "normal";
  return <>
    <div className="flex" onMouseDown={event => event.preventDefault()}>
      <Segments label={s.casing} value={casing} mixed={!editing && types.some(type => type.casing !== casing)}
        onChange={value => {
          if (blocked || (editing && formatSelection(editing, { casing: value }))) return;
          update({ typography: { casing: value } });
        }} options={{
          normal: [s.normal, s.cases.normal],
          "small-caps": [s.smallCaps, <span style={{ fontVariantCaps: "small-caps" }}>{s.cases["small-caps"]}</span>],
          uppercase: [s.uppercase, s.cases.uppercase], lowercase: [s.lowercase, s.cases.lowercase],
        }} />
    </div>
    <div className="flex h-7 gap-0.5 rounded-md bg-control p-0.5">
      {formats.map(([key, Icon, label]) => <div key={key} className="flex flex-1 items-center">
        <button type="button" aria-label={label} disabled={blocked}
          title={key === "kerning" ? label : STRINGS.editor.toolHint.replace("{label}", label).replace("{key}", shortcutLabel(keys[key]))} aria-pressed={pressed(key)}
          onMouseDown={event => event.preventDefault()} onClick={() => apply(key)}
          className="grid h-full flex-1 cursor-pointer place-items-center rounded hover:bg-tool-hover focus-visible:outline-tool-focus aria-pressed:bg-tray aria-pressed:text-tool-active aria-pressed:shadow-tray">
          {Icon ? <Icon size={15} /> : <span className="text-xs font-semibold tracking-[-0.1em]">{s.kerningSample}</span>}
        </button>
      </div>)}
    </div>
  </>;
}
