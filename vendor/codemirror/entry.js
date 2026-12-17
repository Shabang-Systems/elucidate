import { minimalSetup, EditorView } from "codemirror";
import { keymap } from "@codemirror/view";
import { acceptCompletion, autocompletion } from "@codemirror/autocomplete";
import { html } from "@codemirror/lang-html";
import { StreamLanguage } from "@codemirror/language";
import { stexMath } from "@codemirror/legacy-modes/mode/stex";
import commands from "../mathjax/commands.json";

const latex = StreamLanguage.define(stexMath);
const options = commands.map(name => ({ label: "\\" + name, type: "function" }));
const math = [latex, latex.data.of({
  autocomplete(context) {
    const command = context.matchBefore(/\\[a-zA-Z]*/);
    if (!command && !context.explicit) return null;
    return { from: command?.from ?? context.pos, options, validFor: /^\\[a-zA-Z]*$/ };
  },
})];

export function mount(parent, doc, onChange, language, label, selectAll) {
  return new EditorView({
    parent, doc,
    selection: selectAll ? { anchor: 0, head: doc.length } : undefined,
    extensions: [
      minimalSetup,
      language === "math" ? math : html(),
      EditorView.contentAttributes.of({ "aria-label": label }),
      EditorView.lineWrapping,
      autocompletion({ activateOnTypingDelay: 80 }),
      keymap.of([{ key: "Tab", run: acceptCompletion }]),
      EditorView.updateListener.of(view => {
        if (view.docChanged) onChange(view.state.doc.toString());
      }),
    ],
  });
}
