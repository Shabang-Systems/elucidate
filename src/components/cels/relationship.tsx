import { useContext, useState } from "react";
import { connections, type Connection } from "../../api/animation";
import { driveField } from "../../api/cels/drive";
import { setDesk } from "../../api/cels/studio";
import { useAppDispatch } from "../../api/store";
import { STRINGS } from "../../assets/strings.js";
import { NumberField } from "../ui/number-field";
import { useCel } from "./use-cel";
import { WidgetContext } from "./widget-context";

const s = STRINGS.animation;

export function MeasureConnector({ id, zoom }: { id: string; zoom: number }) {
  const points = useContext(WidgetContext);
  const { data, owner, index, modify } = useCel();
  const dispatch = useAppDispatch();
  const [end, setEnd] = useState<{ x: number; y: number; target?: string }>();
  const start = points.get(id)!;
  return (
    <>
      {end && <line pointerEvents="none" x2={end.x} y2={end.y} strokeDasharray="3 3" />}
      <circle
        r={11}
        pointerEvents="all"
        stroke="none"
        className="cursor-crosshair"
        onPointerDown={(e) => {
          if (e.button) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.x - rect.width / 2,
            y = e.clientY - rect.y - rect.height / 2;
          let nearest = { x, y, target: undefined as string | undefined },
            radius = 16;
          for (const [target, p] of points) {
            if (target === id || p.widget !== "measure" || !p.distance) continue;
            const dx = (p.x - start.x) * zoom,
              dy = (p.y - start.y) * zoom;
            const d = Math.hypot(dx - x, dy - y);
            if (d < radius) {
              nearest = { x: dx, y: dy, target };
              radius = d;
            }
          }
          setEnd(nearest);
        }}
        onLostPointerCapture={() => setEnd(undefined)}
        onPointerUp={() => {
          const target = end?.target;
          if (!target) return;
          const links = connections(data, owner, index);
          const path = ["distance", "angle"].find(
            (field) => !links.some((l) => l.target === target && (l.targetProperty ?? l.property) === field),
          );
          if (!path) return;
          const source = driveField(points, links, id, path, Number(start[path]));
          if (!source || source.id === target) return;
          modify((_, step) => {
            step.connect.push({
              id: crypto.randomUUID(),
              source: id,
              target,
              property: path,
              targetProperty: path,
              factor: 1,
              offset: Number(points.get(target)![path]) - Number(start[path]),
            });
          });
          dispatch(setDesk({ tool: undefined }));
        }}
      />
    </>
  );
}

export function Relationship({ link }: { link: Connection }) {
  const points = useContext(WidgetContext);
  const { modify, data, owner, index } = useCel();
  const from = points.get(link.source),
    to = points.get(link.target);
  if (!from || !to) return null;
  const property = link.property,
    targetProperty = link.targetProperty ?? property;
  const factor = link.factor!,
    offset = link.offset;
  const update = (patch: Partial<Connection>, keepPose = false) => {
    const next = { ...link, ...patch };
    const target = next.targetProperty ?? next.property;
    const others = connections(data, owner, index).filter((l) => l.id !== link.id);
    if (
      !next.factor ||
      others.some((l) => l.target === link.target && (l.targetProperty ?? l.property) === target)
    )
      return;
    const driver = driveField(points, others, link.source, next.property, Number(from[next.property]));
    if (!driver || driver.id === link.target) return;
    if (keepPose) next.offset = Number(to[target]) - next.factor * Number(from[next.property]);
    modify((_, step) => {
      step.connect = step.connect.filter((l) => l.id !== link.id);
      step.connect.push(next);
    });
  };
  const preset =
    factor === -1
      ? "sum"
      : factor === 1
        ? offset === 0
          ? "equal"
          : "difference"
        : offset === 0
          ? "ratio"
          : "linear";
  return (
    <>
      <div className="grid grid-cols-2 gap-1">
        {(["property", "targetProperty"] as const).map((k) => (
          <label key={k}>
            {k === "property" ? s.from : s.to}
            <select
              className="control w-full"
              value={k === "property" ? property : targetProperty}
              onChange={(e) => update({ [k]: e.target.value }, true)}
            >
              <option value="distance">{s.distance}</option>
              <option value="angle">{s.angle}</option>
            </select>
          </label>
        ))}
      </div>
      <select
        className="control w-full"
        aria-label={s.relationship}
        value={preset}
        onChange={(e) => {
          const mode = e.target.value;
          if (mode === "equal") update({ factor: 1, offset: 0 });
          else if (mode === "ratio")
            update({ factor: Number(to[targetProperty]) / Number(from[property]), offset: 0 });
          else update({ factor: mode === "sum" ? -1 : mode === "difference" ? 1 : factor }, true);
        }}
      >
        {Object.entries(s.relations).map(([k, label]) => (
          <option key={k} value={k} disabled={k === "ratio" && (!from[property] || !to[targetProperty])}>
            {label}
          </option>
        ))}
      </select>
      {(["factor", "offset"] as const).map((k) => (
        <NumberField
          key={k}
          label={s[k]}
          step={k === "factor" ? 0.1 : 1}
          icon={s[k]}
          min={-1e6}
          max={1e6}
          value={link[k]!}
          onChange={(v, live) => {
            if (!live) update({ [k]: v });
          }}
        />
      ))}
    </>
  );
}
