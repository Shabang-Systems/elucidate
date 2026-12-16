import { PathStroke } from "./path-stroke";
import { useEffect, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { fitPath, incoming, lineTip, pathData, worldKnots, type Knot, type PathContent } from "../api/path";
import type { Box, Point } from "../api/scene";
import { beforeHistory } from "../api/history";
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
        {[-1, 1].map(sign => {
          if (sign < 0 ? saved.straight : nodes[index + 1]?.straight) return null;
          const offset = sign < 0 ? incoming(visible[index]) : handle;
          const base = sign < 0 ? incoming(saved) : saved.handle;
          if (!offset || !base || (!base.x && !base.y)) return null;
          const dx = offset.x * zoom, dy = offset.y * zoom;
          return <g key={sign}>
            <line x2={dx} y2={dy} className="stroke-object-focus" />
            <DragDot id={id} label={STRINGS.editor.tangent} x={dx} y={dy} onCancel={() => setDraft(null)}
              onDrag={(delta, drop, constrain) => {
                const tip = lineTip({ x: 0, y: 0 }, { x: base.x + delta.x / zoom, y: base.y + delta.y / zoom }, constrain);
                const control = sign > 0 ? { handle: tip } : saved.incoming ? { incoming: tip }
                  : { handle: { x: -tip.x, y: -tip.y } };
                change(index, { ...saved, ...control }, drop);
              }} />
          </g>;
        })}
        <g onDoubleClick={event => {
          event.stopPropagation();
          if (content.tool !== "line") change(index, { ...saved, incoming: undefined, handle: handle || saved.incoming ? undefined : { x: 32 / zoom, y: 0 } }, true);
        }}>
          <DragDot id={id} label={STRINGS.editor.anchor} x={0} y={0} marked onDrag={move} onCancel={() => setDraft(null)} />
        </g>
      </g>;
    })}
  </g>;
}
