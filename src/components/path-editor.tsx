import { PathStroke } from "./path-stroke";
import { useEffect, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { fitPath, lineTip, pathData, type Knot, type PathContent } from "../api/path";
import type { Box, Point } from "../api/scene";
import { editPath, editScene } from "../api/slides";
import { useAppDispatch } from "../api/store";
import type { ObjectStyle } from "../api/style";
import { STRINGS } from "../assets/strings.js";
import { SHORTCUTS } from "../shotcuts.js";
import { DragDot } from "./ui/drag-dot";

type Props = { id: string; content: PathContent; box: Box; zoom: number; style: ObjectStyle };

export function PathEditor({ id, content, box, zoom, style }: Props) {
  const dispatch = useAppDispatch();
  const editor = useRef<SVGGElement>(null);
  const [original] = useState(() => content.nodes.map(({ x, y, handle }) => ({
    x: box.x + x * box.width, y: box.y + y * box.height,
    handle: handle && { x: handle.x * box.width, y: handle.y * box.height },
  })));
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
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [nodes]);

  const change = (index: number, node: Knot, drop: boolean) => {
    const next = nodes.slice();
    next[index] = node;
    if (drop) setNodes(next);
    setDraft(drop ? null : next);
  };
  const visible = draft ?? nodes;
  return <g ref={editor} data-path-editor={id} pointerEvents="none">
    <PathStroke d={pathData(visible, content.closed)} paint={style} closed={content.closed}
      fill={content.closed ? style.fill : "none"} />
    {visible.map(({ x, y, handle }, index) => {
      const saved = nodes[index];
      const move = (delta: Point, drop: boolean, constrain: boolean) => {
        const end = { x: saved.x + delta.x / zoom, y: saved.y + delta.y / zoom };
        change(index, { ...saved, ...lineTip(saved, end, constrain) }, drop);
      };
      return <g key={index} transform={`translate(${x} ${y}) scale(${1 / zoom})`}>
        {handle && [-1, 1].map(sign => {
          const dx = sign * handle.x * zoom, dy = sign * handle.y * zoom;
          return <g key={sign}>
            <line x2={dx} y2={dy} className="stroke-object-focus" />
            <DragDot id={id} label={STRINGS.editor.tangent} x={dx} y={dy} onCancel={() => setDraft(null)}
              onDrag={(delta, drop, constrain) => change(index, { ...saved, handle: lineTip({ x: 0, y: 0 }, {
                x: (saved.handle?.x ?? 0) + sign * delta.x / zoom,
                y: (saved.handle?.y ?? 0) + sign * delta.y / zoom,
              }, constrain) }, drop)} />
          </g>;
        })}
        <g onDoubleClick={event => {
          event.stopPropagation();
          if (content.tool !== "line") change(index, { x, y, handle: handle ? undefined : { x: 32 / zoom, y: 0 } }, true);
        }}>
          <DragDot id={id} label={STRINGS.editor.anchor} x={0} y={0} marked onDrag={move} onCancel={() => setDraft(null)} />
        </g>
      </g>;
    })}
  </g>;
}
