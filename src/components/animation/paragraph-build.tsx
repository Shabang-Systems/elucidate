import { leftAligned } from "../../api/morph/fragments";
import { useMemo } from "react";
import { useAppSelector } from "../../api/store";
import { displayText } from "../../api/references";
import type { Box } from "../../api/scene";
import type { Change } from "../../api/animation";
import { groupBounds } from "../../api/pivot";
import { paint } from "../../api/morph/vector";
import type { Item } from "../scene";
import { SceneObject } from "../scene-object";
import { Appearance } from "./appearance";
import { textRuns } from "./text-runs";

type Props = { item: Item; before: Item; after: Item; change: Change; page?: Box; zoom?: number; progress: number };

// Keep the full text layout in each pass. Moving a paragraph must leave
// its line breaks, marker, and the positions of its neighbors unchanged.
export function ParagraphBuild({item, before, after, change, page, zoom, progress}: Props) {
  const text = useAppSelector(state => after.content?.kind === "text" ? displayText(after.content.text, state.slides) : "");
  const fragments = useMemo(() => textRuns(after, text, "paragraph"), [after, text]);
  const rows = change.paragraphs!;
  const fixed = rows.map((value, i) => value === (before.paragraphs?.[i] ?? 1) ? value : 0);
  const style = { ...paint(item), background: undefined };
  return <>
    <Appearance item={item} progress={1}>
      <SceneObject item={{...item, paragraphs:fixed}} ghost zoom={zoom} />
    </Appearance>
    {fragments.map(({ index, runs, markers }) => {
      const start = before.paragraphs?.[index] ?? 1;
      const end = rows[index] ?? 1;
      if (start === end) return null;
      const exiting = end < start;
      const bounds = groupBounds([...runs, ...markers.map(leftAligned)]);
      const effect = exiting ? change.disappear : change.appear;
      if (bounds && (effect?.startsWith("fly") || effect?.startsWith("crawl"))) {
        // Office flies a padded line box beyond the page. These bearings
        // approximate the measured ink clearance at different font sizes.
        const em = style.typography?.size ?? runs[0].height;
        bounds.x -= em * 2/3;
        bounds.y -= em * .375;
        bounds.width += em * 4/3;
        bounds.height += em;
      }
      const paragraphs = rows.map((_, i) => Number(index === i));
      const row = { ...item, style, paragraphs };
      return <Appearance key={index} item={row} page={page} bounds={bounds} exiting={exiting}
        effect={effect} progress={exiting ? 1-progress : progress}>
        <SceneObject item={row} ghost zoom={zoom} />
      </Appearance>;
    })}
  </>;
}
