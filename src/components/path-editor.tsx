import { BendStroke } from "./bend-stroke";
import { PathStroke } from "./path-stroke";
import { useEffect, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { fitPath, pathData, pathEllipse, worldKnots, type Knot, type PathContent } from "../api/path";
import type { Box } from "../api/scene";
import { beforeHistory } from "../api/history";
import { editPath, editScene } from "../api/slides";
import { useAppDispatch } from "../api/store";
import type { ObjectStyle } from "../api/style";
import { SHORTCUTS } from "../shotcuts.js";
import { PathAnchors } from "./path-anchors";

type Props = { id: string; content: PathContent; box: Box; zoom: number; style: ObjectStyle };

export function PathEditor({ id, content, box, zoom, style }: Props) {
  const dispatch = useAppDispatch();
  const editor = useRef<SVGGElement>(null);
  const [original] = useState(() => worldKnots(content, box));
  const [nodes, setNodes] = useState<Knot[]>(original);
  const [draft, setDraft] = useState<Knot[] | null>(null);
  const finish = () => {
    if (nodes !== original) {
      const { x, y, width, height, content: path } = fitPath(content.tool, nodes, content.closed);
      dispatch(editScene({ type: "setPath", id, origin: { x, y }, width, height, content: path }));
    }
    dispatch(editPath(null));
  };
  useHotkeys(SHORTCUTS.components.canvas.finishPath, finish, { preventDefault: true }, [nodes]);
  useHotkeys(SHORTCUTS.components.canvas.cancelPath, () => dispatch(editPath(null)), { preventDefault: true });
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !editor.current?.contains(event.target)) finish();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener(beforeHistory, finish);
    return () => {
      window.removeEventListener(beforeHistory, finish);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [nodes]);

  const update = (next: Knot[], drop: boolean) => {
    if (drop) setNodes(next);
    setDraft(drop ? null : next);
  };
  const visible = draft ?? nodes;
  const path = pathData(visible, content.closed);
  return <g ref={editor} data-path-editor={id} pointerEvents="none">
    <PathStroke d={path} paint={style} closed={content.closed}
      ellipse={content.closed ? pathEllipse(visible) : undefined}
      fill={content.closed ? style.fill : "none"} />
    {content.tool !== "line" && <BendStroke path={path} nodes={nodes} closed={content.closed} zoom={zoom}
      update={update} cancel={() => setDraft(null)} />}
    <PathAnchors id={id} nodes={nodes} visible={visible} zoom={zoom} line={content.tool === "line"}
      change={(index, node, drop) => {
        const next = nodes.slice();
        next[index] = node;
        update(next, drop);
      }} cancel={() => setDraft(null)} />
  </g>;
}
