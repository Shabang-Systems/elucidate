import type { Box } from "../../api/scene";
import { flightEdges, flightOffset } from "../../api/cels/flight";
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
    const progress = linkProgress(timing, transition.progress, transition.duration);
    if (timing?.blinks && progress < 1 && (progress * timing.blinks) % 1 < .5) return null;
    if (!morph && !transition.changes[id]?.unlinked && from.show !== false && to.show !== false && from.content?.kind === "text" &&
        to.content?.kind === "text" && from.content.text !== to.content.text) {
      morph = { from: id, to: id, mode: "move", matching: "content", unit: "word" };
    }
    if (!morph && !transition.changes[id]?.unlinked && (from.content?.kind === "math" || from.content?.kind === "html") &&
        to.content?.kind === from.content.kind && from.content.source !== to.content.source) {
      morph = { from: id, to: id, mode: "morph", matching: "content", unit: "textbox" };
    }
    // A self-link describes how visible content changes. Show and Hide own the fade.
    if (morph && (from.id !== to.id || (from.show !== false && to.show !== false))) {
      const motion = transition.changes[id]?.motion;
      const body = <ObjectMorph from={from} to={to} progress={progress} morph={morph}
        source={<SceneObject item={from} zoom={zoom} ghost />} target={<SceneObject item={to} zoom={zoom} ghost />} />;
      return motion ? <g transform={`translate(${motionOffset(motion, progress, "x")} ${motionOffset(motion, progress, "y")})`}>{body}</g> : body;
    }
    if ((from.show === false) !== (to.show === false)) {
      const entering = from.show === false;
      const effect = transition.changes[id]?.[entering ? "appear" : "disappear"];
      const visible = entering ? progress : 1 - progress;
      const edge = effect && flightEdges[effect];
      if (edge && page) {
        if (visible <= 0) return null;
        const delta = flightOffset(edge, page, flightBox ?? item);
        return <g transform={`translate(${delta.x*(1-visible)} ${delta.y*(1-visible)})`}>
          <Appearance item={item} progress={1}>{object}</Appearance>
        </g>;
      }
      return <Appearance item={item} effect={effect} exiting={!entering} progress={visible}>{object}</Appearance>;
    }
  }
  if (item.show === false) return null;
  const rotate = item.rotation ? `rotate(${item.rotation} ${x + width / 2} ${y + height / 2})` : undefined;
  return <g opacity={item.opacity} transform={rotate} pointerEvents={props.ghost ? "none" : undefined}>{object}</g>;
}
