import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { restoreScene } from "../../api/slides";
import { selectOwner, selectIndex, selectAnimation } from "../../api/cels/studio";
import { sample } from "../../api/cels/preview";
import { linkTiming } from "../../api/cels/timing";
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
        dispatch(restoreScene({ ...current, alignment: undefined }));
        setSheets({ before, current, index, owner });
      }).catch(error => { if (active) console.error(error); });
    return () => { active = false; };
  }, [dispatch, base, owner, index, enabled, draft, positions, pending]);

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
    // Group timelines share the parent clock. Include their rendering instructions.
    if (index && base.animation) {
      const nested = new Set<string>();
      for (const object of Object.values(base.objects)) {
        const path = object.groups ?? [];
        if (object.parent !== owner && !path.includes(owner)) continue;
        for (const group of path.slice(path.indexOf(owner) + 1)) nested.add(group);
      }
      for (const group of nested) {
        const id = base.animation.sequences[group]?.[index - 1]?.id;
        const step = id && base.animation.transitions[id];
        if (!step) continue;
        for (const id of [...Object.keys(step.changes), ...step.morphs.map(m => m.to)]) {
          timings.set(id, linkTiming(step, id));
        }
        Object.assign(changes, step.changes);
        morphs.push(...step.morphs);
      }
    }
    return { before, current, changes, morphs, timings };
  }, [sheets, owner, index, base, transition]);
  const { before, current, changes, morphs } = stack;
  const motion = progress !== undefined && sampled?.index === index && before && current ? {
    before, after: current, progress: sampled.fraction, changes, morphs, timings: stack.timings,
  } : undefined;
  const sampleItems = motion && sampled ? sceneItems(sampled.scene) : undefined;
  return { before, earlier: before && earlier, motion, displayedIndex: sheets?.index, sample: enabled
    ? sampleItems?.filter(item => item.id === slide || item.parent === slide)
    : sampleItems };
}
