import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { restoreScene } from "../../api/slides";
import { selectOwner, selectIndex, selectAnimation } from "../../api/cels/studio";
import { sample } from "../../api/cels/preview";
import { intervalSteps, linkTiming, playbackDuration } from "../../api/cels/timing";
import type { Scene } from "../../api/scene";
import { sceneItems } from "../../views/Editor/layout";

type Sheets = { before?: Scene; current: Scene; index: number; owner: string };
export function useSheets() {
  const dispatch = useAppDispatch();
  const owner = useAppSelector(selectOwner);
  const index = useAppSelector(selectIndex);
  const { base, progress, enabled, ghosts, positions, draft, pending, slide } = useAppSelector(state => state.studio);
  const [sheets, setSheets] = useState<Sheets>();
  const [earlier, setEarlier] = useState<ReturnType<typeof sceneItems>>();
  const [sampled, setSampled] = useState<{ scene: Scene; fraction: number; index: number }>();
  const latest = useRef(0);
  const sampling = progress !== undefined;
  const data = useAppSelector(selectAnimation);
  const sequence = data.sequences[owner];
  const transition = data.transitions[sequence?.[index - 1]?.id ?? owner];
  useLayoutEffect(() => {
    if (pending) return;
    if (!owner && !Object.keys(base.animation?.transitions ?? {}).length && !Object.keys(base.animation?.introduced ?? {}).length) { setSheets(undefined); return; }
    let active = true;
    const at = (i: number) => sample(base, {
      owner, index: draft?.owner === owner && i >= draft.index ? i - 1 : i,
    }, 1, positions);
    Promise.all([at(index), index ? at(index - 1) : undefined])
      .then(([current, before]) => {
        if (!active) return;
        setSheets({ before, current, index, owner });
      }).catch(error => { if (active) console.error(error); });
    return () => { active = false; };
  }, [dispatch, base, owner, index, enabled, draft, positions, pending]);

  // A destination pose becomes editable only after playback finishes.
  useLayoutEffect(() => {
    if (!sampling && !pending && sheets?.index === index && sheets.owner === owner) {
      dispatch(restoreScene({ ...sheets.current, alignment: undefined }));
    }
  }, [dispatch, sheets, index, owner, pending, sampling]);

  // The older shadow is visual only. Never hold up edits or playback for it.
  useEffect(() => {
    setEarlier(undefined);
    if (!enabled || !ghosts || pending || sampling || index < 2 || !owner) return;
    let active = true;
    sample(base, { owner, index: index - 2 }, 1, positions)
      .then(scene => { if (active) setEarlier(sceneItems(scene)); })
      .catch(error => { if (active) console.error(error); });
    return () => { active = false; };
  }, [enabled, ghosts, pending, sampling, index, owner, base, positions]);

  useLayoutEffect(() => {
    latest.current = progress ?? 0;
  }, [progress]);
  // Keep one IPC sample in flight. If rendering runs behind, skip stale ticks.
  useLayoutEffect(() => {
    if (pending || !sampling || !index || !owner) { setSampled(undefined); return; }
    let active = true;
    let frame = 0;
    let last = -1;
    const tick = async () => {
      if (last !== latest.current) {
        last = latest.current;
        const fraction = last;
        try {
          const scene = await sample(base, { owner, index: draft?.owner === owner ? index - 1 : index }, draft ? 1 : fraction, positions);
          if (active) setSampled({ scene, index, fraction });
        } catch (error) { if (active) console.error(error); }
      }
      if (active) frame = requestAnimationFrame(tick);
    };
    void tick();
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [base, index, owner, sampling, transition, positions, draft, pending]);
  const stack = useMemo(() => {
    if (!sheets || sheets.owner !== owner || sheets.index !== index) return {};
    const before = sheets.before && sceneItems(sheets.before);
    const current = sceneItems(sheets.current);
    const timings = new Map(current.map(item => [item.id, linkTiming(transition, item.id)]));
    const changes = { ...transition?.changes };
    const morphs = [...(transition?.morphs ?? [])];
    const steps = intervalSteps(base, { owner, index });
    const duration = Math.max(0, ...steps.map(playbackDuration));
    for (const step of steps) {
      if (step === transition) continue;
      for (const id of [...Object.keys(step.changes), ...step.morphs.map(m => m.to)]) {
        timings.set(id, linkTiming(step, id));
      }
      Object.assign(changes, step.changes);
      morphs.push(...step.morphs);
    }
    return { before, current, changes, morphs, timings, duration };
  }, [sheets, owner, index, base, transition]);
  const { before, current, changes, morphs } = stack;
  const pose = sampled?.index === index ? sampled : undefined;
  const motion = sampling && before && current ? {
    before, after: current, progress: pose?.fraction ?? 0, changes, morphs, timings: stack.timings, duration: stack.duration ?? 0,
  } : undefined;
  // The destination can arrive before the first fractional IPC reply.
  // Hold the source pose until the renderer has a sample for this interval.
  const sampleItems = motion && pose ? sceneItems(pose.scene) : sampling ? before : undefined;
  return { before, current, earlier: before && earlier, motion, displayedIndex: sheets?.index, sample: enabled
    ? sampleItems?.filter(item => item.id === slide || item.parent === slide)
    : sampleItems };
}
