import { useMemo } from "react";
import type { Box } from "../../api/scene";
import { inkMotion } from "../../api/cels/ink-motion";
import { paint } from "../../api/morph/vector";
import { ParagraphBuild } from "./paragraph-build";
import { motionOffset } from "../../api/cels/motion";
import { emphasisActive, linkProgress } from "../../api/cels/timing";
import type { Morph } from "../../api/animation";
import type { Item, SceneTransition } from "../scene";
import { SceneObject, type SceneObjectProps } from "../scene-object";
import { Appearance } from "./appearance";
import { ObjectMorph } from "./object-morph";

type Props = SceneObjectProps & { page?: Box; flightBox?: Box; groupMasked?: boolean; from?: Item; to?: Item; transition?: SceneTransition; morph?: Morph };

export function ScenePose({ from, to, transition, morph, page, flightBox, groupMasked, ...props }: Props) {
  const { item, zoom } = props;
  const { id, x, y, width, height } = item;
  const patch = transition?.changes[id];
  const steps = transition?.timings?.get(id)?.textSteps;
  const length = item.content?.kind === "text" ? item.content.text.length : 0;
  const ink = useMemo(() => from && length && patch && (patch.appear || patch.disappear)
    ? inkMotion(paint(from), patch, length, steps) : undefined, [from, length, patch, steps]);
  const object = <SceneObject {...props} />;
  if (transition && from && to && !patch?.unlinked) {
    const timing = transition.timings?.get(id);
    const marker = transition.changes[id]?.emphasisTiming;
    const blink = marker ?? timing;
    if (blink?.blinks && emphasisActive(blink, transition.progress, transition.duration)) {
      const phase = linkProgress(blink, transition.progress, transition.duration);
      // Snap floating-point noise at half-cycle boundaries to the next half.
      if (phase < 1 && Math.floor(2 * Math.max(0, phase) * blink.blinks + 1e-9) % 2 === 0) return null;
    }
    if (timing?.offset && transition.progress * transition.duration < timing.offset) {
      const held = transition.changes[id]?.rotationTiming ? { ...from, rotation: item.rotation } : from;
      return <ScenePose {...props} item={marker ? item : held} />;
    }
    const progress = linkProgress(timing, transition.progress, transition.duration);
    if (timing?.flash && progress > 0 && progress < 1) {
      if (timing.flash === "out" && progress < .5) return null;
      return <ScenePose {...props} item={{ ...item, show: true }} />;
    }
    if (!morph && from.show !== false && to.show !== false && from.content?.kind === "text" &&
        to.content?.kind === "text" && from.content.text !== to.content.text) {
      morph = { from: id, to: id, mode: "move", matching: "content", unit: "word" };
    }
    if (!morph && (from.content?.kind === "math" || from.content?.kind === "html" || from.content?.kind === "svg") &&
        to.content?.kind === from.content.kind && from.content.source !== to.content.source) {
      morph = { from: id, to: id, mode: from.content.kind === "svg" ? "crossfade" : "morph", matching: "content", unit: "textbox" };
    }
    const change = transition.changes[id];
    // A reversing entrance or exit settles back at its starting visibility.
    // The authored target is the turning point of each pass.
    const targetShow = timing?.autoReverse ? change?.show ?? to.show : to.show;
    const visibility = !item.reveal?.textSteps && (from.show === false) !== (targetShow === false);
    const effect = change?.[from.show === false ? "appear" : "disappear"];
    // A self-link describes how visible content changes. Show and Hide own the fade.
    if (morph && (from.id !== to.id || (from.show !== false && to.show !== false))) {
      const motion = transition.changes[id]?.motion;
      const body = <ObjectMorph from={from} to={to} progress={progress} morph={morph}
        source={<SceneObject item={from} zoom={zoom} ghost />} target={<SceneObject item={to} zoom={zoom} ghost />} />;
      return motion ? <g transform={`translate(${motionOffset(motion, progress, "x")} ${motionOffset(motion, progress, "y")})`}>{body}</g> : body;
    }
    if (ink && !visibility && from.show !== false && progress > 0 && progress < 1) {
      return <ParagraphBuild item={item} before={from} after={to} page={page}
        change={change} progress={progress} zoom={zoom} steps={steps} ink={ink} />;
    }
    if (timing?.textSteps && !item.reveal?.textSteps && item.content?.kind === "text" && progress > 0 && progress < 1 &&
        (visibility || (from.show !== false && change?.paragraphs))) {
      return <ParagraphBuild item={item} before={from} after={to} page={page}
        change={change} progress={progress} zoom={zoom} steps={timing.textSteps} />;
    }
    if (visibility) {
      const entering = from.show === false;
      // Text content is discrete. Use the visible wording throughout a
      // reveal while preserving explicitly authored flight and wipe geometry.
      const endpoint = entering ? to : from;
      const body = endpoint.content?.kind === "text" && item.content?.kind === "text" ?
        <SceneObject {...props} item={{ ...item, content:endpoint.content }} /> : object;
      return <Appearance item={item} effect={effect} exiting={!entering} page={page} bounds={flightBox}
        progress={groupMasked ? 1 : entering ? progress : 1 - progress}>{body}</Appearance>;
    }
    if (from.show !== false && item.content?.kind === "text" && change?.paragraphs &&
        progress > 0 && progress < 1 && [change.appear, change.disappear].some(effect =>
          effect && effect !== "fade" && effect !== "typewriter")) {
      return <ParagraphBuild item={item} before={from} after={to} page={page}
        change={change} progress={progress} zoom={zoom} />;
    }
  }
  if (item.show === false) return null;
  if (item.reveal && !item.reveal.textSteps && !groupMasked) {
    return <Appearance item={item} {...item.reveal} page={page} bounds={flightBox}>{object}</Appearance>;
  }
  const rotate = item.rotation ? `rotate(${item.rotation} ${x + width / 2} ${y + height / 2})` : undefined;
  return <g opacity={item.opacity} transform={rotate} pointerEvents={props.ghost ? "none" : undefined}>{object}</g>;
}
