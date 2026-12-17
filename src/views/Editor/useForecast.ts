import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useMemo, useState } from "react";
import type { Scene, SceneEdit } from "../../api/scene";
import { useAppSelector } from "../../api/store";
import type { Preview } from "./useAlignment";
import { selectOwner } from "../../api/cels/studio";
import { sceneItems } from "./layout";

// All handles and property scrubs share the commit solver. Superseded replies
// cannot resurrect a footprint after release or cancellation.
export function useForecast(placement?: Preview) {
  const owner = useAppSelector(selectOwner);
  const positions = useAppSelector(state => state.studio.positions);
  const { layoutPreview, resize } = useAppSelector(state => state.slides.viewport);
  const [ghostId] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState<{ scene: Scene; id: string }>();
  const edit = useMemo<SceneEdit | undefined>(() => {
    if (layoutPreview) return layoutPreview;
    if (resize?.edit) return resize.edit;
    if (!placement || !(placement.target || placement.source.frame)) return;
    const { source, snap, pointer, absolute, copying } = placement;
    if (!source.content) return;
    const origin = snap.origin;
    if (source.id && !copying) return { type: "moveObject", id: source.id, pointer, absolute, origin };
    return { type: "addObject", content: source.content, id: ghostId, origin, pointer, absolute, width: source.width, height: source.height };
  }, [placement, layoutPreview, resize, ghostId]);
  useEffect(() => {
    if (!edit || !isTauri() || !("id" in edit)) {
      setResult(undefined);
      return;
    }
    let active = true;
    const tick = requestAnimationFrame(() => {
      void invoke<Scene>("preview_layout", { edit, view: { owner, positions } }).then(scene => {
        if (active) setResult({ scene, id: edit.id });
      }).catch(() => { if (active) setResult(undefined); });
    });
    return () => { active = false; cancelAnimationFrame(tick); };
  }, [edit, owner, positions]);
  return useMemo(() => {
    if (!result || !edit || !("id" in edit) || result.id !== edit.id) return;
    return { id: result.id, items: sceneItems(result.scene) };
  }, [result, edit]);
}
