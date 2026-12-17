import {minimalSetup,EditorView} from "codemirror";
import {html} from "@codemirror/lang-html";
export function mount(parent,doc,onChange){
 return new EditorView({parent,doc,extensions:[minimalSetup,html(),EditorView.lineWrapping,EditorView.updateListener.of(view=>{if(view.docChanged)onChange(view.state.doc.toString())})]})
}
