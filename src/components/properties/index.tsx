import { toggleProperties } from "../../api/workspace";
import { resolvedFont, useDocumentFonts } from "../../api/media/document-fonts";
import { PlacementFields } from "./placement";
import { PinMenu } from "../cels/pin-menu";
import { useVisibility } from "../cels/use-visibility";
import { PoseFields } from "../cels/pose-fields";
import { CapFields } from "./caps";
import { BackgroundField } from "./background";
import { LayoutFields } from "./layout";
import { CropFields } from "./crop";
import { ArcFields } from "./arc";
import { useEffect, useMemo, type ReactNode } from "react";
import { editScene, previewLayout, previewStyle } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { hasCaps, hasFill, mixedKeys, savedStyle, styleChanges, type StylePatch } from "../../api/selection-style";
import { selectionType } from "../../api/text-runs";
import { STRINGS } from "../../assets/strings.js";
import { useShortcutScope } from "../../api/useShortcutScope";
import { AlignmentFields } from "./alignment";
import { EffectFields } from "./effects";
import { PaintFields } from "./paint";
import { TextFormatFields } from "./text-format";
import { measureTextSize } from "../text-metrics";
import { TypographyFields } from "./typography";

function PropertyTray({ children }: { children: ReactNode }) {
  const scope = useShortcutScope("properties", { activate: "hover" });
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector(state => state.workspace.propertiesCollapsed);
  const label = collapsed ? STRINGS.properties.expand : STRINGS.properties.collapse;
  return <aside {...scope} data-properties="" aria-label={STRINGS.properties.title}
    className="group absolute top-10 right-3 select-none text-xs text-tray-icon">
    <button type="button" aria-expanded={!collapsed} aria-label={label} title={label}
      className="absolute top-0 right-0 z-10 grid size-6 cursor-pointer place-items-center rounded-full text-control-muted hover:text-tool-active focus-visible:text-tool-active"
      onClick={() => dispatch(toggleProperties())}>
      <span className={`rounded-full bg-current transition-[width,height,color] duration-150 motion-reduce:transition-none ${collapsed ? "size-3 text-tool-active" : "h-0.5 w-3"}`} />
    </button>
    <div hidden={collapsed} className="flex max-h-[calc(100dvh-8rem)] w-64 flex-col overflow-hidden rounded-lg border border-tray-edge bg-tray pt-6 shadow-tray transition-colors duration-100 group-data-[shortcut-active=true]:border-scope-focus group-focus-within:border-scope-focus">
      <div className="grid grid-cols-1 gap-3 overflow-auto overscroll-contain px-3 pb-3">
        {!collapsed && children}
      </div>
    </div>
  </aside>;
}

export default function Properties({ ids }: { ids: string[] }) {
  useDocumentFonts();
  const { enabled: animating, link } = useAppSelector(state => state.studio);
  const setVisible = useVisibility();
  const dispatch = useAppDispatch();
  const objects = useAppSelector(state => state.slides.objects);
  const slide = useAppSelector(state => ids.length === 1 && state.slides.slides[ids[0]]);
  const preview = useAppSelector(state => state.slides.viewport.stylePreview);
  const parents = useMemo(() => new Set(ids.map(id => objects[id]?.parent ?? null)), [ids, objects]);
  useEffect(() => () => { dispatch(previewStyle(null)); dispatch(previewLayout(null)); }, [dispatch]);
  if (slide) return <PropertyTray><BackgroundField id={ids[0]} /></PropertyTray>;
  if (!ids.every(id => objects[id])) return null;
  const visible = ids.some(id => objects[id].show !== false);
  const images = ids.filter(id => objects[id].content.kind === "image");
  const circles = ids.filter(id => objects[id].content.kind === "circle");
  const saved = ids.map(id => {
    const style = savedStyle(objects[id]);
    const type = style.typography;
    if (!type || !objects[id].pdf) return style;
    return { ...style, typography: { ...type, font: resolvedFont(objects[id], type.font) } };
  });
  const values = ids.map((id, i) => preview?.[id] ?? saved[i]);
  const paths = values.filter((_, i) => hasCaps(objects[ids[i]]));
  const fills = values.filter((_, i) => hasFill(objects[ids[i]]));
  const types = values.flatMap(({ typography }) => typography ? [{ bulletAlign: "auto" as const, bulletFont: "", ...typography, bulletGap: typography.bulletGap ?? typography.size / 2, bullet: typography.bullet ?? "none" as const }] : []);
  const emphasis = saved.flatMap(({ typography }, i) => {
    const content = objects[ids[i]].content;
    if (!typography || content.kind !== "text") return [];
    return typography.runs?.length && content.text.length
      ? [selectionType(typography, typography.runs, 0, content.text.length)] : [typography];
  });
  const type = saved.find(style => style.typography)?.typography;
  const single = ids.length === 1 ? objects[ids[0]] : undefined;
  const text = single?.content.kind === "text" && !single.frame ? single.content : undefined;
  const clearPreview = () => dispatch(previewStyle(null));
  const update = (patch: StylePatch, live = false) => {
    const styles = styleChanges(objects, ids, patch);
    dispatch(previewStyle(live ? styles : null));
    if (!live && Object.keys(styles).length) dispatch(editScene({ type: "setStyle", styles }));
  };

  return <PropertyTray>
    {!link && !parents.has(null) && <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="accent-tool-active" checked={visible}
        ref={input => { if (input) input.indeterminate = visible && ids.some(id => objects[id].show === false); }}
        onChange={() => setVisible(ids, !visible)} />
      {STRINGS.properties.visible}
    </label>}
    {ids.length === 1 && <LayoutFields id={ids[0]} />}
    {!animating && <AlignmentFields ids={ids} framed={!parents.has(null)} flex={ids.some(id => objects[id].frame)} />}
    <PlacementFields ids={ids} />
    {animating && ids.length === 1 && <><PinMenu id={ids[0]} /><PoseFields id={ids[0]} /></>}
    <hr className="border-control-edge first:hidden" />
    {images.length > 0 && <><CropFields ids={images} /><hr className="border-control-edge" /></>}
    {circles.length > 0 && <><ArcFields ids={circles} /><hr className="border-control-edge" /></>}
    {type && <>
      <TypographyFields value={{ ...types[0], font: type.font, face: type.face, bullet: type.bullet ?? "none" }} mixed={mixedKeys(types)}
        clearPreview={clearPreview} update={(typography, live) => update({ typography }, live)}>
        <TextFormatFields types={emphasis} update={update} />
      </TypographyFields>
      {!animating && text && <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="accent-tool-active" checked={!!text.autoSize}
          onChange={event => {
            const autoSize = event.target.checked;
            dispatch(editScene({ type: "setText", id: ids[0], text: text.text, autoSize,
              size: autoSize ? measureTextSize(text.text, type) : undefined }));
          }} />
        {STRINGS.properties.autoSize}
      </label>}
      <hr className="border-control-edge" />
    </>}
    {paths.length > 0 && <CapFields paths={paths} update={update} clearPreview={clearPreview} />}
    <PaintFields clearPreview={clearPreview} parents={parents} values={values} boxes={values.filter(style => style.typography)} fills={fills} update={update} />
    <EffectFields values={values} kinds={ids.map(id => objects[id].content.kind)} update={update} cancel={clearPreview} />
  </PropertyTray>;
}
