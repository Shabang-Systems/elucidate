import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useMemo, useState } from "react";
import type { AuthorEdit } from "../../api/cels/preview";
import type { Scene, SceneEdit } from "../../api/scene";
import { useAppSelector } from "../../api/store";
import type { Preview } from "./useAlignment";
import { selectOwner } from "../../api/cels/studio";
import { sceneItems } from "./layout";

// All handles and property scrubs share the commit solver. Superseded replies
// cannot resurrect a footprint after release or cancellation.
export function useForecast(placement?: Preview) {
  const { layoutPreview, resize } = useAppSelector(state => state.slides.viewport);
  const [ghostId] = useState(() => crypto.randomUUID());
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
  const scene = useLayoutPreview(edit && "id" in edit ? edit : undefined);
  return useMemo(() => {
    if (scene && edit && "id" in edit) return { id: edit.id, items: sceneItems(scene) };
  }, [scene, edit]);
}

export function useLayoutPreview(edit?: AuthorEdit) {
  const owner = useAppSelector(selectOwner);
  const positions = useAppSelector(state => state.studio.positions);
  const [result, setResult] = useState<{ scene: Scene; edit: AuthorEdit }>();
  useEffect(() => {
    if (!edit || !isTauri()) {
      setResult(undefined);
      return;
    }
    let active = true;
    const tick = requestAnimationFrame(() => {
      void invoke<Scene>("preview_layout", { edit, view: { owner, positions } }).then(scene => {
        if (active) setResult({ scene, edit });
      }).catch(() => { if (active) setResult(undefined); });
    });
    return () => { active = false; cancelAnimationFrame(tick); };
  }, [edit, owner, positions]);
  if (!result || !edit) return;
  // A drag can reuse its last solved geometry. Two template choices for
  // the same target must never share a preview.
  if (edit === result.edit || (edit.type !== "applyTemplate" && "id" in edit &&
      "id" in result.edit && edit.id === result.edit.id)) return result.scene;
}
