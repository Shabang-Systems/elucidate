import { useSlideSnapshots } from "./use-slide-snapshots";
import { SlideConnections } from "../../components/slide-connections";
import { useSheets } from "../../components/cels/use-sheets";
import { Ghosts } from "../../components/cels/ghosts";
import { Hierarchy } from "../../components/cels/hierarchy";
import { targetMembers } from "../../components/cels/visibility";
import { useVisibility } from "../../components/cels/use-visibility";
import { Controls } from "../../components/cels/controls";
import { useConnect } from "../../components/cels/use-connect";
import { animationScopes } from "../../api/cels/timing";
import { hiddenObjects } from "../../api/cels/author";
import { selectAnimation, selectOwner, selectIndex, setDesk } from "../../api/cels/studio";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tapDistance, useCanvasDrag } from "./useCanvasDrag";
import { useForecast } from "./useForecast";
import { SpacingOverlay } from "../../components/spacing-overlay";
import { Footprint, PlacementPreview } from "../../components/footprint";
import { STRINGS } from "../../assets/strings.js";
import { PathPreview } from "../../components/path-preview";
import SelectionBox from "../../components/selection-box";
import AlignmentGuides from "../../components/alignment-guides";
import Scene, { type Translation } from "../../components/scene";
import { useOverview } from "./use-overview";
import { indexArtwork } from "./visibility";
import { selectItems, selectItemMap } from "./layout";
import { useGesture } from "@use-gesture/react";
import { activate, release } from "../../api/focus";
import { useShortcutScope } from "../../api/useShortcutScope";
import { marqueeIds } from "../../api/selection";
import { beforeHistory, finishGesture, preview } from "../../api/history";
import { GroupOutlines } from "../../components/group-outlines";
import { useObjectMenu } from "./useObjectMenu";
import { groupCommands, selectGroups } from "../../api/groups";
import { enterGroup, setSelection, editPath, hoverObject, panBy, setMarquee, zoomAt } from "../../api/slides";
import { store, useAppDispatch, useAppSelector } from "../../api/store";
import Minimap from "../../components/minimap";
import { SHORTCUTS } from "../../shotcuts.js";

const macOS = navigator.platform.startsWith("Mac");

export default function Canvas({ pan, editSource }: { pan: boolean; editSource?: (object:{id:string;kind:"html"|"svg"|"math";source:string})=>void }) {
  const dispatch = useAppDispatch();
  const { x, y, zoom, spacingHint, marquee, tool, selection, hovered, editingPath } = useAppSelector(state => state.slides.viewport);
  const minimapOpen = useAppSelector(state => state.slides.minimapOpen);
  const [home] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const [size, setSize] = useState(home);
  useEffect(() => {
    const resize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const committed = useAppSelector(selectItems);
  const { enabled, link, slide, ghosts, progress, positions, tool: animationTool } = useAppSelector(state => state.studio);
  const index = useAppSelector(selectIndex);
  const sheets = useSheets();
  const previewing = progress !== undefined;
  const target = useRef<HTMLDivElement>(null);
  const localPoint = useCallback((x: number, y: number) => {
    const bounds = target.current!.getBoundingClientRect();
    return { x: x - bounds.left, y: y - bounds.top };
  }, []);
  const { onDrag, draggedCrumb, solved, placement, placing: stamping, clear, hover, drawing } = useCanvasDrag(pan, localPoint);
  const placing = stamping || drawing.drawing;
  const forecast = useForecast(placement);
  const items = sheets.sample ?? solved?.items ?? (!enabled && (!placement || placement.resizing) && forecast ? forecast.items : committed);
  const stable = useMemo(() => enabled ? null : indexArtwork(committed), [enabled, committed]);
  const { snapshots, images, warming } = useSlideSnapshots(stable);
  const artwork = useMemo(() => !stable || items === committed ? stable : indexArtwork(items), [stable,items,committed]);
  const moving = placement?.moving;
  const {canvas,live,detail,peripheral} = useOverview(artwork,images,{x,y,zoom},size,selection.ids,moving);
  const visible = live ?? items;
  const saved = useAppSelector(selectItemMap);
  const byId = useMemo(() => items === committed ? saved : new Map(items.map(item => [item.id, item])), [items, committed, saved]);
  const menu = useObjectMenu(!enabled && !pan && (tool === "select" || tool === "resize"));
  const { hint, gesture, ...connect } = useConnect(byId, sheets.before);
  const source = gesture?.start, destination = gesture?.target;
  const showControls = enabled && !previewing && !pan && !editingPath;
  const groups = useAppSelector(selectGroups);
  const animation = useAppSelector(selectAnimation);
  const owner = useAppSelector(selectOwner);
  const visibility = showControls && animationTool === "visibility";
  const toggle = useVisibility();
  const hidden = useMemo(() => {
    const ids = new Set<string>();
    if (owner && enabled) for (const scope of animationScopes(saved.values(), owner)) {
      for (const id of hiddenObjects(animation, scope, index)) ids.add(id);
    }
    if (!enabled) for (const page of new Set([...Object.keys(animation.sequences), ...Object.keys(animation.transitions)])) {
      if (saved.get(page)?.kind !== "slide") continue;
      const frames = animation.sequences[page] ?? [];
      const at = frames.findIndex(f => f.id === positions[page]) + 1;
      for (const id of hiddenObjects(animation, page, at)) ids.add(id);
    }
    for (const id of ids) {
      const frame = saved.get(id)?.frame;
      if (frame && saved.get(frame)?.show === false) ids.delete(id);
    }
    return ids;
  }, [animation, owner, index, saved, enabled, positions]);
  const selected = marquee ? groups.expand(marqueeIds(items, {
    x: (marquee.x - x) / zoom, y: (marquee.y - y) / zoom,
    width: marquee.width / zoom, height: marquee.height / zoom,
  })) : selection.ids;
  const selectedGroup = enabled && groupCommands(groups, selected).ungroup;
  const highlighted = hovered ? byId.get(hovered) : undefined;
  const dragging = placement?.resizing ? undefined : placement?.source.id || undefined;
  const movingIds = dragging && !solved ? placement?.moving : undefined;
  const translation: Translation | undefined = dragging && placement ? {
    "--drag-x": `${placement.snap.origin.x - placement.source.x}px`,
    "--drag-y": `${placement.snap.origin.y - placement.source.y}px`,
  } : undefined;
  const focus = useShortcutScope("canvas");
  const cancelled = useRef(false);
  const begin = () => dispatch(activate({ scope: "canvas", layer: "gesture" }));
  const pending = useRef<ReturnType<typeof panBy | typeof zoomAt> | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  const flush = useCallback(() => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    const action = pending.current;
    pending.current = undefined;
    if (action) dispatch(preview(action));
  }, [dispatch]);
  const finish = useCallback(() => {
    flush();
    dispatch(release({ scope: "canvas", layer: "gesture" }));
    dispatch(finishGesture());
  }, [dispatch, flush]);

  // Collapse only equivalent input. A reversal at the zoom limit or a
  // moving pinch origin must be applied in order to preserve the anchor.
  const move = (edit: ReturnType<typeof panBy | typeof zoomAt>) => {
    const last = pending.current;
    if (panBy.match(last) && panBy.match(edit)) {
      pending.current = panBy({ x:last.payload.x + edit.payload.x, y:last.payload.y + edit.payload.y });
    } else if (zoomAt.match(last) && zoomAt.match(edit) &&
      last.payload.origin.x === edit.payload.origin.x && last.payload.origin.y === edit.payload.origin.y &&
      (last.payload.factor < 1) === (edit.payload.factor < 1)) {
      pending.current = zoomAt({ origin:edit.payload.origin, factor:last.payload.factor * edit.payload.factor });
    } else {
      if (last) flush();
      pending.current = edit;
    }
    frame.current ??= requestAnimationFrame(flush);
  };

  useEffect(() => {
    const blur = () => {
      cancelled.current = true;
      clear();
      finish();
    };
    window.addEventListener(beforeHistory, blur);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener(beforeHistory, blur);
      window.removeEventListener("blur", blur);
      finish();
    };
  }, [finish, clear]);

  useGesture({
    onDragStart: () => { flush(); cancelled.current = false; begin(); },
    onWheelStart: begin,
    onPinchStart: begin,
    onDragEnd: finish,
    onWheelEnd: finish,
    onPinchEnd: finish,
    onDrag: state => cancelled.current ? "cancel" : onDrag(state),
    onWheel({ event, delta: [dx, dy], active, pinching }) {
      if (!active) return;
      event.preventDefault();
      if (pinching) return;
      if (event.ctrlKey || (macOS && event.metaKey)) {
        const origin = localPoint(event.clientX, event.clientY);
        const factor = 1 + Math.abs(dy) / 100;
        move(zoomAt({ origin, factor: dy > 0 ? 1 / factor : factor }));
        return;
      }
      const horizontal = event[SHORTCUTS.components.canvas.panHorizontal];
      const vertical = event[SHORTCUTS.components.canvas.panVertical];
      if (horizontal || vertical) {
        const distance = Math.abs(dx) >= Math.abs(dy) ? -dx : -dy;
        move(panBy(horizontal ? { x: distance, y: 0 } : { x: 0, y: distance }));
        return;
      }
      move(panBy({ x: -dx, y: -dy }));
    },
    onPinch({ active, origin: [x, y], movement: [scale], memo }) {
      if (!active || scale <= 0) return;
      if (marquee) dispatch(setMarquee(null));
      move(zoomAt({ origin: localPoint(x, y), factor: scale / (memo ?? 1) }));
      return scale;
    },
  }, {
    target,
    eventOptions: { passive: false },
    drag: { tapsThreshold: tapDistance, pointer: { buttons: [1, 4], keys: false } },
    pinch: { pinchOnWheel: false, from: [1, 0] },
  });

  return (
    <>
      {warming && <span role="progressbar" className="pointer-events-none absolute right-4 top-12 z-20 size-3.5 animate-spin rounded-full border-[1.5px] border-tray-edge border-t-tool-active" />}
      <div
        ref={target}
        data-editor-canvas
        {...focus}
        {...connect}
        onContextMenu={menu.open}
        onDoubleClick={event => {
          if (link || previewing || animationTool || placing || pan || editingPath || !(event.target instanceof Element)) return;
          const id = event.target.closest("[data-object]")?.getAttribute("data-object");
          const group = id && groups.unit.get(id);
          if (group && id) {
            dispatch(setDesk({ inspect: undefined, progress: undefined, playing: false }));
            dispatch(enterGroup(group));
            const index = store.getState();
            dispatch(setSelection(selectGroups(index).expand([id])));
            return;
          }
          const content = id && byId.get(id)?.content;
          if (id && content && (content.kind === "html" || content.kind === "svg" || content.kind === "math")) editSource?.({id,...content});
          if (id && content && content.kind === "path" && content.tool !== "line") dispatch(editPath(id));
        }}
        onPointerOver={({ target, buttons }) => {
          if (link || pan || placing || buttons) return;
          if (!(target instanceof Element)) return;
          if (target.closest("[data-hierarchy],[data-bullet-show]")) return;
          const id = target.getAttribute("data-group-edge") ?? target.closest("[data-object]")?.getAttribute("data-object") ?? null;
          if (id !== hovered) {
            if (visibility && store.getState().studio.visibilityTarget) dispatch(setDesk({ visibilityTarget: undefined }));
            dispatch(hoverObject(id));
          }
        }}
        onClickCapture={event => {
          if (draggedCrumb.current && event.detail && event.target instanceof Element && event.target.closest("[data-crumb]"))
            event.stopPropagation();
        }}
        onClick={event => {
          if (!visibility || !(event.target instanceof Element) || event.target.closest("[data-cel-control]")) return;
          const id = store.getState().studio.visibilityTarget ?? event.target.getAttribute("data-group-edge")
            ?? event.target.closest("[data-object]")?.getAttribute("data-object");
          if (!id) return;
          const ids = targetMembers(byId, id);
          toggle(ids, !ids.some(key => byId.get(key)?.show !== false), event.altKey);
        }}
        onPointerMove={event => {
          if (!pan && tool === "pen" && !event.buttons && drawing.draft.length) {
            const point = localPoint(event.clientX, event.clientY);
            drawing.setCursor({ x: (point.x - x) / zoom, y: (point.y - y) / zoom });
          }
          if (stamping && !event.buttons) hover(event.clientX, event.clientY, event[SHORTCUTS.components.canvas.bypassSnap]);
        }}
        onPointerLeave={() => {
          dispatch(hoverObject(null));
          if (stamping) clear();
          drawing.setCursor(null);
        }}
        className={`absolute inset-0 touch-none select-none outline-none transition-shadow duration-100 data-[shortcut-active=true]:inset-ring data-[shortcut-active=true]:inset-ring-scope-focus ${pan ? "cursor-grab active:cursor-grabbing" : placing ? tool === "text" ? "cursor-text" : "cursor-crosshair" : placement?.copying ? "cursor-copy" : dragging ? "cursor-grabbing" : "cursor-default"}`}
      >
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full overflow-visible transition-[filter] duration-200"
          style={{ filter: warming ? "blur(1px)" : undefined }}
        >
          <g style={translation} transform={`translate(${x} ${y}) scale(${zoom})`}>
            {enabled && !sheets.motion ? <>
              <Scene items={items.filter(item => item.kind === "slide")} zoom={zoom} />
              <Ghosts items={items} destination={sheets.current} before={sheets.before} earlier={sheets.earlier} slide={slide} zoom={zoom} ghosts={ghosts && !previewing}
                index={sheets.displayedIndex ?? index}>
                <Scene hiddenTargets={!link ? hidden : undefined} items={items.filter(item => item.kind === "object")} zoom={zoom}
                  interactive={!previewing && !pan && !placing && !dragging && !marquee} movingIds={movingIds} copying={placement?.copying} />
              </Ghosts>
            </> : <Scene hiddenTargets={!enabled ? hidden : undefined} items={visible} peripheral={peripheral} transition={sheets.motion} zoom={enabled ? zoom : detail} interactive={!previewing && !pan && !placing && !dragging && !marquee} movingIds={movingIds} copying={placement?.copying} />}
            {spacingHint && selected.length === 1 && !placing && !dragging &&
              <SpacingOverlay id={selected[0]} items={byId} hint={spacingHint} zoom={zoom} />}
            {!pan && tool === "pen" && !drawing.draft.length && visible.map(({ id, content, x, y, width, height }) => {
              if (content?.kind !== "path" || content.closed) return null;
              return [content.nodes[0], content.nodes[content.nodes.length - 1]].map((node, i) =>
                <g key={id + i} transform={`translate(${x + node.x * width} ${y + node.y * height}) scale(${1 / zoom})`}>
                  <circle data-extend={id} data-end={i ? "end" : "start"} aria-label={STRINGS.editor.extendPath}
                    className="peer cursor-crosshair" r={10} fill="transparent" pointerEvents="all" />
                  <g className="hidden peer-hover:block stroke-object-focus" pointerEvents="none">
                    <circle r={4} className="fill-handle" />
                    <path d="M6 -9h6m-3 -3v6" strokeWidth={1.5} />
                  </g>
                </g>);
            })}
            {drawing.drawing && <PathPreview existing={drawing.existing} nodes={drawing.draft} pen={tool === "pen"} cursor={drawing.cursor} zoom={zoom} />}
            {!previewing && !pan && !placing && !editingPath && (
              <>
                <GroupOutlines items={byId} selected={selected} hovered={hovered} moving={movingIds} />
                {highlighted && !groups.unit.has(highlighted.id) && !selected.includes(highlighted.id) && !dragging && !marquee && <SelectionBox item={highlighted} />}
                {selected.map(id => {
                  if (selectedGroup || groups.unit.has(id)) return null;
                  const item = byId.get(id);
                  return item && <SelectionBox key={id} item={item} selected multiple={!!marquee || selected.length > 1}
                    moving={movingIds?.has(id) || dragging === item.parent && !!dragging} />;
                })}
              </>
            )}
            {showControls && (!dragging || solved) && <Controls hidden={hidden} widgets={solved?.widgets} items={byId} before={sheets.before} zoom={zoom} />}
            {source && gesture && <line x1={source.x + source.width/2} y1={source.y + source.height/2}
              x2={destination ? destination.x + destination.width/2 : (gesture.x-x)/zoom}
              y2={destination ? destination.y + destination.height/2 : (gesture.y-y)/zoom}
              className="stroke-tool-active" strokeDasharray={destination ? undefined : "3 3"} vectorEffect="non-scaling-stroke" />}
            {destination && <rect data-link-target={destination.id} x={destination.x} y={destination.y}
              width={destination.width} height={destination.height} fill="none"
              className="stroke-tool-active" vectorEffect="non-scaling-stroke" />}
            {!enabled && placement && !placement.resizing && forecast && <Footprint {...forecast} current={saved} zoom={zoom} />}
            {placing && placement && !dragging && !forecast && (
              <PlacementPreview {...placement.snap.origin} width={placement.source.width} height={placement.source.height} circle={tool === "circle"} />
            )}
            {placement && !placement.target && (placing || dragging || placement.resizing) && <AlignmentGuides snap={placement.snap} box={placement.source} zoom={zoom} />}
          </g>
        </svg>
        {!enabled && <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />}
        {!link && !pan && !placing && !editingPath && !previewing && !selection.editing && !marquee &&
          (!animationTool || visibility) && <div className={dragging ? "pointer-events-none opacity-0" : undefined}>
            <Hierarchy items={byId} hovered={hovered} />
          </div>}
        {marquee && (
          <div
            className="pointer-events-none absolute border border-selection-edge bg-selection-fill"
            style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }}
          />
        )}
        {!enabled && <SlideConnections items={items} camera={{ x, y, zoom }}
        moving={placement?.source.kind === "slide" && movingIds?.has(placement.source.id)
          ? { id: placement.source.id, origin: placement.copying ? placement.source : placement.snap.origin } : undefined}
        interactive={!placing && !pan && !editingPath && !dragging && !marquee && tool === "select"} />}
      </div>
      {showControls && hint && <div className="pointer-events-none absolute top-10 left-1/2 w-max max-w-[calc(100%-3rem)] -translate-x-1/2 text-center text-balance rounded-lg border border-tray-edge bg-tray px-3 py-1.5 text-xs font-medium text-control-muted shadow-tray">{hint}</div>}
      {menu.panel}
      {artwork && minimapOpen && <Minimap pages={artwork.slides} snapshots={snapshots} size={size} home={home} camera={{ x, y, zoom }} items={items} movingIds={movingIds} copying={placement?.copying} translation={translation} />}
    </>
  );
}
