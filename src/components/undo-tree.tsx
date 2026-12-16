import { useEffect, useRef } from "react";
import { usePanelDismiss } from "../api/usePanelDismiss";
import { useShortcutScope } from "../api/useShortcutScope";
import { navigate } from "../api/history";
import { useAppDispatch, useAppSelector } from "../api/store";
import { selectTreeRows, showTree, type Row, type Moment } from "../api/tree";
import { STRINGS } from "../assets/strings.js";

const labels = STRINGS.tree;

type MomentRowProps = {
  node: Moment;
  row: Row;
  index: number;
  current: React.RefObject<HTMLButtonElement | null>;
};

const rowHeight = 24;
const indent = 12;

function MomentRow({ node, row, index, current }: MomentRowProps) {
  const dispatch = useAppDispatch();
  const { id, depth, onPath, parentRow, parentDepth } = row;
  return (
    <button
      ref={node.current ? current : null}
      aria-current={node.current ? "step" : undefined}
      onClick={() => dispatch(navigate({ type: "select", id }))}
      className="relative flex w-full cursor-pointer items-center gap-2 rounded-sm pr-2 text-xs hover:bg-tool-hover aria-[current=step]:bg-tree-current"
      style={{ height: rowHeight, paddingLeft: 8 + depth * indent }}
    >
      {parentRow >= 0 && (
        <span
          aria-hidden
          className={`pointer-events-none absolute border-b-2 border-l-2 ${onPath ? "z-10 border-tree-path" : "z-1 border-tree-edge"}`}
          style={{
            bottom: rowHeight / 2 - 1,
            height: (index - parentRow) * rowHeight,
            left: 11 + parentDepth * indent,
            width: (depth - parentDepth) * indent + 1,
          }}
        />
      )}
      <span aria-hidden className={`relative z-20 size-2 rounded-full border-2 ${onPath ? "border-tree-path bg-tree-path" : "border-tree-edge bg-tray"} ${node.current ? "outline-2 outline-offset-1 outline-tree-path" : ""}`} />
      <span className="font-medium">{labels[node.change]}</span>
    </button>
  );
}

export default function UndoTree() {
  const dispatch = useAppDispatch();
  const nodes = useAppSelector(state => state.tree.nodes);
  const panel = usePanelDismiss<HTMLElement>("undoTree", showTree);
  const current = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [nodes]);

  const rows = useAppSelector(selectTreeRows);
  const focus = useShortcutScope("undoTree", {
    activate: "hover",
    handlers: {
      previous: () => dispatch(navigate("previous")),
      next: () => dispatch(navigate("next")),
      parent: () => dispatch(navigate("undo")),
      child: () => dispatch(navigate("redo")),
    },
  });

  return (
    <aside {...focus} ref={panel} aria-label={labels.title}
      className="absolute top-10 right-3 max-h-[calc(100dvh-8rem)] w-fit min-w-32 max-w-[calc(100%-2rem)] overflow-auto overscroll-contain rounded-lg border border-tray-edge bg-tray p-1 text-tray-icon shadow-tray transition-colors duration-100 data-[shortcut-active=true]:border-scope-focus">
      {!rows.length && <p className="px-2 text-xs text-tree-muted">{labels.loading}</p>}
      <div className="relative min-w-max">
        {rows.map((row, index) => (
          <MomentRow
            key={row.id}
            row={row}
            index={index}
            node={nodes[row.id]}
            current={current}
          />
        ))}
      </div>
    </aside>
  );
}
