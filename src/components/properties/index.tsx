import { resolvedFont, useDocumentFonts } from "../../api/media/document-fonts";
import { PlacementFields } from "./placement";
import { PoseFields } from "../cels/pose-fields";
import { CapFields } from "./caps";
import { BackgroundField } from "./background";
import { LayoutFields } from "./layout";
import { ArcFields } from "./arc";
import { useEffect, useMemo } from "react";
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
import { TypographyFields } from "./typography";

export default function Properties({ ids }: { ids: string[] }) {
  useDocumentFonts();
  const animating = useAppSelector(state => state.studio.enabled);
  const dispatch = useAppDispatch();
  const scope = useShortcutScope("properties", { activate: "hover" });
  const objects = useAppSelector(state => state.slides.objects);
  const slide = useAppSelector(state => ids.length === 1 && state.slides.slides[ids[0]]);
  const preview = useAppSelector(state => state.slides.viewport.stylePreview);
  const parents = useMemo(() => new Set(ids.map(id => objects[id]?.parent ?? null)), [ids, objects]);
  useEffect(() => () => { dispatch(previewStyle(null)); dispatch(previewLayout(null)); }, [dispatch]);
  const tray = { ...scope, "data-properties": "", "aria-label": STRINGS.properties.title,
    className: "absolute top-10 right-3 grid grid-cols-1 max-h-[calc(100dvh-8rem)] w-64 select-none gap-3 overflow-auto overscroll-contain rounded-lg border border-tray-edge bg-tray p-3 text-xs text-tray-icon shadow-tray transition-colors duration-100 data-[shortcut-active=true]:border-scope-focus focus-within:border-scope-focus" };
  if (slide) return <aside {...tray}><BackgroundField id={ids[0]} /></aside>;
  if (!ids.every(id => objects[id])) return null;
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
  const types = values.flatMap(({ typography }) => typography ? [{ ...typography, bulletGap: typography.bulletGap ?? typography.size / 2, bullet: typography.bullet ?? "none" as const }] : []);
  const emphasis = saved.flatMap(({ typography }, i) => {
    const content = objects[ids[i]].content;
    if (!typography || content.kind !== "text") return [];
    return typography.runs?.length && content.text.length
      ? [selectionType(typography, typography.runs, 0, content.text.length)] : [typography];
  });
  const type = saved.find(style => style.typography)?.typography;
  const clearPreview = () => dispatch(previewStyle(null));
  const update = (patch: StylePatch, live = false) => {
    const styles = styleChanges(objects, ids, patch);
    dispatch(previewStyle(live ? styles : null));
    if (!live && Object.keys(styles).length) dispatch(editScene({ type: "setStyle", styles }));
  };

  return <aside {...tray}>
    {ids.length === 1 && <LayoutFields id={ids[0]} />}
    {!animating && <AlignmentFields ids={ids} framed={!parents.has(null)} flex={ids.some(id => objects[id].frame)} />}
    <PlacementFields ids={ids} />
    {animating && ids.length === 1 && <PoseFields id={ids[0]} />}
    <hr className="border-control-edge first:hidden" />
    {circles.length > 0 && <><ArcFields ids={circles} /><hr className="border-control-edge" /></>}
    {type && <>
      <TypographyFields value={{ ...types[0], font: type.font, face: type.face, bullet: type.bullet ?? "none" }} mixed={mixedKeys(types)}
        clearPreview={clearPreview} update={(typography, live) => update({ typography }, live)}>
        <TextFormatFields types={emphasis} update={update} />
      </TypographyFields>
      <hr className="border-control-edge" />
    </>}
    {paths.length > 0 && <CapFields paths={paths} update={update} clearPreview={clearPreview} />}
    <PaintFields clearPreview={clearPreview} parents={parents} values={values} boxes={values.filter(style => style.typography)} fills={fills} update={update} />
    <EffectFields values={values} kinds={ids.map(id => objects[id].content.kind)} update={update} cancel={clearPreview} />
  </aside>;
}
