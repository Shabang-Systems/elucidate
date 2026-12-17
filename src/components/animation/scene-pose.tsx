import { hasMoveContent } from "../../api/morph/fragments";
import type { Box } from "../../api/scene";
import { ParagraphBuild } from "./paragraph-build";
import { motionOffset } from "../../api/cels/motion";
import { linkProgress } from "../../api/cels/timing";
import type { Morph } from "../../api/animation";
import type { Item, SceneTransition } from "../scene";
import { SceneObject, type SceneObjectProps } from "../scene-object";
import { Appearance } from "./appearance";
import { ObjectMorph } from "./object-morph";

type Props = SceneObjectProps & { page?: Box; flightBox?: Box; from?: Item; to?: Item; transition?: SceneTransition; morph?: Morph };

export function ScenePose({ from, to, transition, morph, page, flightBox, ...props }: Props) {
  const { item, zoom } = props;
  const { id, x, y, width, height } = item;
  const object = <SceneObject {...props} />;
  if (transition && from && to) {
    const timing = transition.timings?.get(id);
    if (timing?.offset && transition.progress * transition.duration < timing.offset) {
      return <ScenePose {...props} item={transition.changes[id]?.rotationTiming ? { ...from, rotation: item.rotation } : from} />;
    }
    const progress = linkProgress(timing, transition.progress, transition.duration);
    if (timing?.flash && progress > 0 && progress < 1) {
      if (timing.flash === "out" && progress < .5) return null;
      return <ScenePose {...props} item={{ ...item, show: true }} />;
    }
    if (timing?.blinks && progress < 1 && (progress * timing.blinks) % 1 < .5) return null;
    if (!morph && !transition.changes[id]?.unlinked && from.show !== false && to.show !== false && from.content?.kind === "text" &&
        to.content?.kind === "text" && from.content.text !== to.content.text) {
      morph = { from: id, to: id, mode: "move", matching: "content", unit: "word" };
    }
    if (!morph && !transition.changes[id]?.unlinked && (from.content?.kind === "math" || from.content?.kind === "html") &&
        to.content?.kind === from.content.kind && from.content.source !== to.content.source) {
      morph = { from: id, to: id, mode: "morph", matching: "content", unit: "textbox" };
    }
    const change = transition.changes[id];
    const visibility = (from.show === false) !== (to.show === false);
    const effect = change?.[from.show === false ? "appear" : "disappear"];
    const textEntrance = visibility && !morph && !change?.unlinked && (!effect || effect === "fade") &&
      from.content?.kind === "text" && to.content?.kind === "text" && from.content.text !== to.content.text;
    if (morph?.mode === "move" || textEntrance) {
      const left = hasMoveContent(from), right = hasMoveContent(to);
      if (!left && !right) return null;
      if (left !== right) {
        const visible = left ? from : to;
        return <Appearance item={visible} progress={left ? 1 - progress : progress}>
          <SceneObject item={visible} zoom={zoom} ghost />
        </Appearance>;
      }
    }
    // A self-link describes how visible content changes. Show and Hide own the fade.
    if (morph && (from.id !== to.id || (from.show !== false && to.show !== false))) {
      const motion = transition.changes[id]?.motion;
      const body = <ObjectMorph from={from} to={to} progress={progress} morph={morph}
        source={<SceneObject item={from} zoom={zoom} ghost />} target={<SceneObject item={to} zoom={zoom} ghost />} />;
      return motion ? <g transform={`translate(${motionOffset(motion, progress, "x")} ${motionOffset(motion, progress, "y")})`}>{body}</g> : body;
    }
    if (visibility) {
      const entering = from.show === false;
      // Text content is discrete. Use the visible wording throughout a
      // reveal while preserving explicitly authored flight and wipe geometry.
      const endpoint = entering ? to : from;
      const body = endpoint.content?.kind === "text" && item.content?.kind === "text" ?
        <SceneObject {...props} item={{ ...item, content:endpoint.content }} /> : object;
      return <Appearance item={item} effect={effect} exiting={!entering} page={page} bounds={flightBox}
        progress={entering ? progress : 1 - progress}>{body}</Appearance>;
    }
    if (from.show !== false && item.content?.kind === "text" && change?.paragraphs &&
        progress > 0 && progress < 1 && [change.appear, change.disappear].some(effect =>
          effect && effect !== "fade" && effect !== "typewriter")) {
      return <ParagraphBuild item={item} before={from} after={to} page={page}
        change={change} progress={progress} zoom={zoom} />;
    }
  }
  if (item.show === false) return null;
  const rotate = item.rotation ? `rotate(${item.rotation} ${x + width / 2} ${y + height / 2})` : undefined;
  return <g opacity={item.opacity} transform={rotate} pointerEvents={props.ghost ? "none" : undefined}>{object}</g>;
}
