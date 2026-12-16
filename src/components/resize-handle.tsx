import { directions, type Handle } from "../api/selection";

type HandleProps = { id: string; handle: Handle; width: number; height: number };

export default function ResizeHandle({ id, handle, width, height }: HandleProps) {
  const [hx, hy] = directions[handle];
  const x = (hx + 1) * width / 2;
  const y = (hy + 1) * height / 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-2.5} y={-2.5} width={5} height={5} className="fill-handle stroke-object-focus" />
      <rect data-object={id} data-handle={handle} x={-6} y={-6} width={12} height={12}
        fill="transparent" pointerEvents="all" style={{ cursor: `${handle}-resize` }} />
    </g>
  );
}
