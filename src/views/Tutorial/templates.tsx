import { configureStore } from "@reduxjs/toolkit";
import { useState } from "react";
import { Provider } from "react-redux";
import { reducers } from "../../api/store";
import { editScene } from "../../api/slides";
import { defaultCircle } from "../../api/style";
import { STRINGS } from "../../assets/strings.js";
import { Templates } from "../../components/templates";

// Use the editor's picker and edits without the document's history or disk writer.
export function CircleTemplates({ fill, dismiss }: { fill: string; dismiss: (color?: string) => void }) {
  const [library] = useState(() => {
    const demo = configureStore({ reducer: reducers });
    const id = "circle";
    demo.dispatch(editScene({ type: "addObject", id, origin: { x: 0, y: 0 },
      width: 180, height: 180, content: { kind: "circle" } }));
    for (const [name, color] of [[STRINGS.tutorial.mint, "#A0EEC0"], [STRINGS.tutorial.blue, defaultCircle.fill], ["", fill]]) {
      demo.dispatch(editScene({ type: "setStyle", styles: { [id]: { ...defaultCircle, fill: color } } }));
      if (name) demo.dispatch(editScene({ type: "saveTemplate", id, name }));
    }
    return demo;
  });
  return <Provider store={library}>
    <Templates id="circle" onDismiss={accepted => dismiss(accepted ? library.getState().slides.objects.circle.style?.fill : undefined)} />
  </Provider>;
}
