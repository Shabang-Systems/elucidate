import { leftAligned } from "../../api/morph/fragments";
import { useMemo } from "react";
import { useAppSelector } from "../../api/store";
import { displayText } from "../../api/references";
import type { Box } from "../../api/scene";
import { inkPhase, inkRuns, type inkMotion } from "../../api/cels/ink-motion";
import { inlineReveal, revealRuns, stepProgress } from "../../api/cels/text-steps";
import type { Change, TextSteps } from "../../api/animation";
import { groupBounds } from "../../api/pivot";
import { defaultType } from "../../api/style";
import { paint } from "../../api/morph/vector";
import type { Item } from "../scene";
import { SceneObject } from "../scene-object";
import { Appearance } from "./appearance";
import { textRuns } from "./text-runs";

type Props = { ink?: ReturnType<typeof inkMotion>; steps?: TextSteps; item: Item; before: Item; after: Item; change: Change; page?: Box; zoom?: number; progress: number };

// Keep the full text layout in each pass. Moving a paragraph must leave
// its line breaks, marker, and the positions of its neighbors unchanged.
export function ParagraphBuild({item, before, after, change, page, zoom, progress, steps, ink}: Props) {
  const endpoint = change.show === false ? before : after;
  const text = useAppSelector(state => endpoint.content?.kind === "text" ? displayText(endpoint.content.text, state.slides) : "");
  const inline = steps && [change.appear, change.disappear].every(inlineReveal);
  const rows = change.paragraphs;
  const fragments = useMemo(() => {
    if (ink) return textRuns(endpoint, text, ink.offsets);
    if (inline) return [];
    if (!steps) return textRuns(endpoint, text, "paragraph");
    return textRuns({ ...endpoint, paragraphs: rows ? undefined : endpoint.paragraphs }, text, steps.offsets);
  }, [endpoint, text, steps, inline, rows, ink]);
  const textLayer = (unit?: number) => {
    const moving = ink && unit !== undefined ? ink.units[unit].side : undefined;
    const base = paint(moving === "disappear" ? before : rows || ink ? item : endpoint);
    const type = base.typography ?? defaultType;
    const runs = ink
      ? inkRuns(moving === "appear" ? ink.runs : type.runs, ink.units, change, progress, steps, unit)
      : revealRuns(text, base, before.paragraphs, change, steps!, progress, unit);
    const typography = { ...type, runs };
    const style = { ...base, typography, background: unit === undefined ? base.background : undefined };
    return { ...item, content: endpoint.content, style, paragraphs: rows ? undefined : endpoint.paragraphs };
  };
  const fixed = rows?.map((value, i) => value === (before.paragraphs?.[i] ?? 1) ? value : 0);
  const style = { ...paint(item), background: undefined };
  return <>
    {(steps || ink) && <Appearance item={item} progress={1}>
      <SceneObject item={textLayer()} ghost zoom={zoom} />
    </Appearance>}
    {!steps && fixed && <Appearance item={item} progress={1}>
      <SceneObject item={{...item, paragraphs:fixed}} ghost zoom={zoom} />
    </Appearance>}
    {fragments.map(({ index, paragraph, runs, markers }) => {
      const start = rows ? before.paragraphs?.[paragraph] ?? 1 : Number(before.show !== false);
      const end = rows ? rows[paragraph] ?? 1 : Number(change.show !== false);
      const unit = ink?.units[index];
      if (unit ? !unit.side : start === end) return null;
      const exiting = unit ? unit.side === "disappear" : end < start;
      const effect = exiting ? change.disappear : change.appear;
      const phase = unit ? inkPhase(unit, progress, steps) : steps ? stepProgress(steps, index, progress) : progress;
      if ((steps || ink) && (phase <= 0 || phase >= 1 || inlineReveal(effect))) return null;
      const bounds = groupBounds([...runs, ...markers.map(leftAligned)]);
      if (bounds && (effect?.startsWith("fly") || effect?.startsWith("crawl"))) {
        // Office flies a padded line box beyond the page. These bearings
        // approximate the measured ink clearance at different font sizes.
        const em = style.typography?.size ?? runs[0].height;
        bounds.x -= em * 2/3;
        bounds.y -= em * .375;
        bounds.width += em * 4/3;
        bounds.height += em;
      }
      const row = steps || ink ? textLayer(index) : { ...item, style, paragraphs: rows?.map((_, i) => Number(index === i)) };
      return <Appearance key={index} item={row} page={page} bounds={bounds} exiting={exiting}
        effect={effect} progress={exiting ? 1-phase : phase}>
        <SceneObject item={row} ghost zoom={zoom} />
      </Appearance>;
    })}
  </>;
}
