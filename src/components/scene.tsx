import { radialCopies } from "../api/repeat";
import { Shadow } from "./shadow";
import { effectGroups, revealMask } from "../api/cels/flight";
import { Appearance } from "./animation/appearance";
import { Crossfade } from "./animation/crossfade";
import { fadePose } from "../api/cels/fade";
import { SlideThumbnail } from "./slide-thumbnail";
import { collectReveal, type RevealRun } from "./animation/reveal-runs";
import { activeOpacity, partialAppearance } from "../api/cels/timing";
import { Glass } from "./glass";
import { GradientPaint } from "./gradient";
import { isolationRuns } from "../api/media/pdf-mask-layout";
import { PdfGroup } from "./media/pdf-group";
import { usePdfLayers } from "./media/pdf-layer";
import { PageTurn } from "./cels/page-turn";
import type { SlideEffect, Change, Morph, Pose, Timing } from "../api/animation";
import type { ObjectStyle } from "../api/style";
import { ScenePose } from "./animation/scene-pose";
import { memo, useCallback, useId, useState, type CSSProperties } from "react";
import { useAppSelector } from "../api/store";
import type { Box, Content, Reveal } from "../api/scene";
import SlideLabel from "./slide-label";

export type Item = Box & Pose & { reveal?: Reveal; pdf?: string; pdfIndex?: number; pdfPage?: number; groups?: string[]; style?: ObjectStyle; id: string; kind: "slide" | "object"; content?: Content; parent?: string | null; frame?: string; gradient?: ObjectStyle["gradient"]; background?: string | null; name?: string | null };
export type SceneTransition = {
  before: Item[];
  after: Item[];
  page?: SlideEffect & { t: number };
  dissolve?: number;
  blackout?: number;
  progress: number;
  duration: number;
  timings?: Map<string, Timing>;
  frameVisibility?: ReadonlyMap<string, string>;
  turnVisibility?: ReadonlyMap<string, boolean>;
  emphasisGroups?: Map<string, { id: string }>;
  flights?: Map<string, Box & { id: string }>;
  morphs: Morph[];
  changes: Record<string, Change>;
};

const ArtworkPose = memo(ScenePose);

type SceneProps = {
  thumbnails?: ReadonlyMap<string, Item[]>;
  snapshots?: ReadonlyMap<string, string>;
  peripheral?: ReadonlySet<string>;
  ghost?: boolean;
  transition?: SceneTransition;
  items: Item[];
  zoom?: number;
  interactive?: boolean;
  hiddenTargets?: ReadonlySet<string>;
  copying?: boolean;
  movingIds?: ReadonlySet<string>;
};

export type Translation = CSSProperties & { "--drag-x": string; "--drag-y": string };

export default memo(function Scene({ items, copying, movingIds, ...props }: SceneProps) {
  const fade = props.transition;
  if (fade && (fade.page || fade.dissolve !== undefined)) {
    const target = fade.after[0];
    const outgoing = <PageLayer items={fade.before} target={target} zoom={props.zoom} />;
    const incoming = <PageLayer items={fade.after} target={target} zoom={props.zoom} />;
    if (fade.page) return <PageTurn box={fade.after[0]} effect={fade.page}
      before={outgoing} after={incoming} />;
    const dissolve = fade.dissolve ?? 0;
    if (fade.blackout !== undefined) {
      const { x, y, width, height } = target;
      return <>
        {dissolve ? incoming : outgoing}
        <rect x={x} y={y} width={width} height={height} fill="black" opacity={fade.blackout} />
      </>;
    }
    const { opacity, background, gradient } = fade.after[0];
    // A translucent destination cannot cover the outgoing page by itself.
    // Sum weighted, premultiplied pages before compositing onto the stage.
    if ((opacity ?? 1) < 1 || background?.length === 9 || (gradient && gradient.kind !== "none")) {
      return <Crossfade from={outgoing} to={incoming} progress={dissolve} />;
    }
    // Composite the two opaque pages once. Fading each object independently
    // leaks the background through coincident shapes and overlapping ink.
    return <>
      {outgoing}
      <g opacity={dissolve}>{incoming}</g>
    </>;
  }
  if (!copying || !movingIds) return <SceneLayer items={items} movingIds={movingIds} {...props} />;
  const copies = items.filter(item => movingIds.has(item.id) || (item.parent != null && movingIds.has(item.parent)));
  return <>
    <SceneLayer items={items} zoom={props.zoom} thumbnails={props.thumbnails} snapshots={props.snapshots} />
    <SceneLayer items={copies} zoom={props.zoom} movingIds={movingIds} thumbnails={props.thumbnails} snapshots={props.snapshots} />
  </>;
});

function PageLayer({ items, target, zoom }: { items: Item[]; target: Box; zoom?: number }) {
  const source = items[0];
  const layer = <SceneLayer items={items} zoom={zoom} ghost />;
  if (source.width === target.width && source.height === target.height) return layer;

  // The transition uses destination coordinates. Clip the old page to its
  // fitted bounds so off-slide artwork cannot spill into the letterbox.
  const scale = Math.min(target.width / source.width, target.height / source.height);
  const width = source.width * scale, height = source.height * scale;
  return <>
    <rect x={target.x} y={target.y} width={target.width} height={target.height} fill="black" />
    <svg x={target.x + (target.width - width) / 2} y={target.y + (target.height - height) / 2}
      width={width} height={height} overflow="hidden"
      viewBox={`${source.x} ${source.y} ${source.width} ${source.height}`}>
      <rect x={source.x} y={source.y} width={source.width} height={source.height} fill="white" />
      {layer}
    </svg>
  </>;
}

function SceneLayer({ items: source, thumbnails, snapshots, peripheral, zoom, interactive, hiddenTargets, movingIds, ghost, transition }: SceneProps) {
  const [covered, cover] = useState(() => new Set<string>());
  const settle = useCallback((id: string, ready: boolean) => cover(old => {
    if (old.has(id) === ready) return old;
    const updated = new Set(old);
    if (ready) updated.add(id);
    else updated.delete(id);
    return updated;
  }), []);
  const items = covered.size && thumbnails?.size ? source.filter(item => !item.parent ||
    !covered.has(item.parent) || !thumbnails.has(item.parent) || !snapshots?.has(item.parent)) : source;
  const before = new Map(transition?.before.map(item => [item.id, item]));
  const after = new Map(transition?.after.map(item => [item.id, item]));
  const morphs = new Map(transition?.morphs.filter(m => before.has(m.from) && after.has(m.to)).map(m => [m.to, m]));
  const consumed = new Set([...morphs.values()].filter(m => !m.copy).map(m => m.from));
  if (ghost) interactive = false;
  const prefix = useId().replace(/:/g, "");
  const preview = useAppSelector(state => state.slides.viewport.stylePreview);
  const repeats = radialCopies(items, ghost ? undefined : preview);
  const frames = items.filter(item => item.content?.kind === "frame");
  const byFrame = new Map(frames.map(frame => [frame.id, frame]));
  const ancestors = new Map<string, string[]>();
  const clipped = (id: string, node: React.JSX.Element) => {
    for (const frame of ancestors.get(id) ?? []) {
      if (movingIds?.has(id) && !movingIds.has(frame)) continue;
      node = <g key={id} clipPath={`url(#${prefix}-${frame})`}>{node}</g>;
    }
    return node;
  };
  const pdf = usePdfLayers(items, zoom, movingIds, interactive, new Set([...morphs.keys(), ...consumed]), peripheral, transition?.changes);
  // A label and backing imported from one shape share a single alpha mask.
  // Keep nonadjacent runs separate so unrelated layers retain their z-order.
  const composites: { group: string; start: number; end: number; opacity: number }[] = [];
  const reveals: RevealRun[] = [];
  const heldFrames = new Map<string, Item>();
  const heldGroups = items.some(item => item.reveal && item.groups?.length)
    ? effectGroups(items, {}, "held") : undefined;
  const pages = new Map<string, Item>();
  const layer = items.map((item, index) => {
    const { id, kind, x, y, width, height, name } = item;
    const moving = movingIds?.has(id) || (item.parent != null && movingIds?.has(item.parent));
    const transform = moving ? "translate(var(--drag-x), var(--drag-y))" : undefined;
    if (kind === "object") {
      if (item.frame) {
        const clips = ancestors.get(item.frame) ?? [];
        const parent = byFrame.get(item.frame)?.content;
        ancestors.set(id, parent?.kind === "frame" && parent.layout.clip ? [...clips, item.frame] : clips);
      }
      if (interactive && item.show === false && hiddenTargets?.has(id)) {
        return clipped(id, <rect key={id} data-object={id} data-hidden-target={id}
          x={x} y={y} width={width} height={height} fill="transparent" pointerEvents="all"
          transform={item.rotation ? `rotate(${item.rotation} ${x + width/2} ${y + height/2})` : undefined} />);
      }
      const frameId = transition?.frameVisibility?.get(id);
      const frame = frameId && byFrame.get(frameId);
      const frameExits = frame && before.get(frame.id)?.show !== false;
      // A fractional appearance is already sampled. Apply its mask once,
      // even when a frame or group owns the reveal for several layers.
      const owner = frameId ?? id;
      const sampled = transition && !morphs.has(id) && partialAppearance(transition.changes[owner], before.get(owner)?.show);
      const heldFrame = item.content?.kind === "frame" && item.reveal ? item : item.frame ? heldFrames.get(item.frame) : undefined;
      if (heldFrame && item.content?.kind === "frame") heldFrames.set(id, heldFrame);
      const held = heldFrame?.reveal ?? item.reveal;
      const heldBox = heldFrame ?? heldGroups?.get(id);
      const page = after.get(item.parent ?? "") ?? pages.get(item.parent ?? "");
      const heldMask = held && heldBox && (heldFrame || revealMask(held.effect)) &&
        collectReveal(reveals, index, heldBox, id, held, held.exiting, page);
      const frameEffect = !sampled && frame && transition && frameExits !== transition.changes[frame.id].show &&
        collectReveal(reveals, index, frame, frame.id, transition, !!frameExits, after.get(item.parent ?? ""));
      if (pdf.has(id)) return pdf.get(id) ? clipped(id, <g key={id} id={prefix+"-art-"+id} style={{transform}}>{pdf.get(id)}</g>) : null;
      const morph = morphs.get(id);
      if (!morph && consumed.has(id)) return null;
      let from = before.get(morph?.from ?? id), to = after.get(id);
      // The frame owns the reveal. Sample each child's own motion and ink underneath.
      if (frameEffect && from && to && !morph) {
        const show = transition.turnVisibility?.get(id) ?? ((frameExits ? from : to).show !== false);
        if (!show) return null;
        if (from.show === false) from = { ...from, show };
        if (to.show === false) to = { ...to, show };
        if (item.show === false) item = { ...item, show };
      }
      const fade = !sampled && transition && from && to && fadePose(from, to, transition, morph);
      if (fade) item = fade;
      const group = transition?.emphasisGroups?.get(id)?.id;
      const timing = transition?.timings?.get(id);
      const bounds = heldBox ?? transition?.flights?.get(id);
      const change = !sampled && bounds ? transition?.changes[id] : undefined;
      const exiting = from?.show !== false;
      const effect = exiting ? change?.disappear : change?.appear;
      const target = timing?.autoReverse ? change?.show ?? to?.show : to?.show;
      let groupMasked = !!frameEffect || !!heldMask;
      if (!frameEffect && bounds && transition && from && to && !morph && effect && revealMask(effect) && exiting === (target === false)) {
        groupMasked = collectReveal(reveals, index, bounds, id, transition, exiting);
      }
      const marker = transition?.changes[id]?.emphasisTiming ?? timing;
      if (transition && group && marker?.temporaryOpacity !== undefined) {
        const alpha = activeOpacity(marker, transition.progress, transition.duration);
        if (alpha !== undefined) {
          const last = composites[composites.length-1];
          if (last?.group === group && last.end === index) last.end++;
          else composites.push({ group, start: index, end: index+1, opacity: alpha });
          item = { ...item, opacity: marker.absoluteOpacity ? 1 : before.get(id)?.opacity ?? 1 };
        }
      }
      const style = (!ghost ? preview?.[id] : undefined) ?? item.style;
      const repeat = repeats.get(id);
      const artId = prefix+"-art-"+id;
      const pose = { item, flightBox: bounds, groupMasked, page, from, to,
        zoom: zoom && item.content?.kind !== "path" ? 1 : zoom, morph, transition: fade || sampled ? undefined : transition };
      const artwork = <ArtworkPose {...pose} interactive={interactive} ghost={ghost} />;
      const filter = style?.effect === "blur" ? `blur(${style.blur ?? 12}px)` : undefined;
      const glass = style?.effect === "glass" && item.show !== false;
      // Pointer deltas are in canvas coordinates, outside the object's rotation.
      return clipped(id, <g key={id} style={{ mixBlendMode: style?.blend, filter }}>
        {glass && <g style={{ transform }}>
          <Glass item={{ ...item, style }} prefix={prefix} moving={moving}
            behind={items.slice(0, index).filter(other => other.id === item.parent || (other.kind === "object" && other.parent === item.parent))} />
        </g>}
        {(style?.effect === "shadow" || style?.effect === "glow") &&
          <Shadow item={item} style={style} artId={artId} moving={moving}>
            {[item, from, to].some(v => v?.content?.kind === "text" || v?.content?.kind === "html")
              ? <ArtworkPose {...pose} ghost /> : null}
          </Shadow>}
        {repeat ? <g style={{ transform }}>
          <g id={artId}>{artwork}</g>
          {Array.from({ length: repeat.count - 1 }, (_, i) => {
            const rotation = `rotate(${(i+1)*360/repeat.count} ${repeat.x} ${repeat.y})`;
            // SVG use omits foreignObject. Render read-only copies of rich content.
            return item.content?.kind === "text" || item.content?.kind === "html"
              ? <g key={i} transform={rotation} data-object={interactive ? id : undefined}>
                  <ArtworkPose {...pose} ghost />
                </g>
              : <use key={i} href={"#" + artId} data-object={interactive ? id : undefined} transform={rotation}/>;
          })}
        </g> : <g id={artId} style={{ transform }}>{artwork}</g>}
      </g>);
    }

    pages.set(id, item);
    const box = { x, y, width, height };
    const draft = !ghost ? preview?.[id] : undefined;
    const fill = draft?.fill ?? item.background ?? undefined;
    const gradient = draft?.gradient ?? item.gradient;
    const paint = gradient && gradient.kind !== "none" ? prefix + "-paint-" + id : undefined;
    return (
      <g key={id} style={{ transform }}>
        {zoom && width * zoom >= 120 && !ghost && <SlideLabel id={id} name={name} box={box} interactive={interactive} />}
        {paint && gradient && <GradientPaint box={box} id={paint} start={fill ?? "#FFFFFF"} gradient={gradient}/>}
        <rect id={prefix+"-art-"+id} {...box} data-surface={id} fillOpacity={item.opacity} style={{ fill: paint ? `url(#${paint})` : fill }} pointerEvents={interactive ? "all" : "none"}
          className={zoom && !ghost && !(zoom < .2 && peripheral?.has(id)) ? "fill-slide drop-shadow-[0_1px_3px_var(--color-slide-shadow)]" : "fill-slide"} />
        {zoom && !ghost && (
          <rect {...box} data-slide={id} fill="none" stroke="transparent" strokeWidth={5}
            vectorEffect="non-scaling-stroke" pointerEvents={interactive ? "stroke" : "none"} className="peer cursor-grab active:cursor-grabbing" />
        )}
        {!ghost && <rect {...box} vectorEffect="non-scaling-stroke" pointerEvents="none" fill="none"
          className={moving ? "stroke-slide-focus" : "stroke-slide-edge transition-colors duration-100 peer-hover:stroke-slide-focus"} />}
      </g>
    );
  });
  for (const run of [...isolationRuns(items, pdf), ...composites, ...reveals].sort((a,b) => (a.end-a.start) - (b.end-b.start))) {
    const { start, end } = run;
    const children = layer.slice(start, end);
    layer.fill(null, start, end);
    if ("effect" in run) {
      layer[start] = <Appearance key={run.item.id+start} item={run.item} effect={run.effect}
        progress={run.progress} exiting={run.exiting} page={run.page}>{children}</Appearance>;
      continue;
    }
    layer[start] = "opacity" in run
      ? <g key={run.group+start} opacity={run.opacity}>{children}</g>
      : <PdfGroup key={"isolate-" + items[start].id} group={run.group} items={items.slice(start, end)}
          zoom={zoom} moving={movingIds}>{children}</PdfGroup>;
  }
  return <>
    <defs>{frames.map(({ id, x, y, width, height, content }) => content?.kind === "frame" && content.layout.clip &&
      <clipPath key={id} id={`${prefix}-${id}`}>
        <rect x={x} y={y} width={width} height={height} rx={content.layout.radius}
          style={{ transform: movingIds?.has(id) ? "translate(var(--drag-x), var(--drag-y))" : undefined }} />
      </clipPath>)}</defs>
    {layer}
    {!!snapshots?.size && items.map(page => {
      if (page.kind !== "slide") return null;
      const src = snapshots.get(page.id);
      return src && <SlideThumbnail key={page.id} page={page} src={src} reduced={!!thumbnails?.has(page.id)} settle={settle}/>;
    })}
    {zoom && !ghost && frames.map(({ id, x, y, width, height, content, show }) => show !== false && content?.kind === "frame" &&
      clipped(id, <g key={id} style={{ transform: movingIds?.has(id) ? "translate(var(--drag-x), var(--drag-y))" : undefined }}>
        <rect x={x} y={y} width={width} height={height} rx={content.layout.radius}
          data-object={id} fill="none" stroke="transparent" strokeWidth={7} vectorEffect="non-scaling-stroke"
          pointerEvents={interactive ? "stroke" : "none"} className="cursor-move" />
      </g>))}
  </>;
}
