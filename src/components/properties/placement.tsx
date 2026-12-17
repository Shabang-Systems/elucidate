import type { Placement } from "../../api/scene";
import { editScene } from "../../api/slides";
import { useAppDispatch, useAppSelector } from "../../api/store";
import { Property } from "../cels/property";

const fields: Placement[] = ["x", "y", "width", "height", "rotation", "opacity"];

export function PlacementFields({ id }: { id: string }) {
  const dispatch = useAppDispatch();
  const animating = useAppSelector(state => state.studio.enabled);
  const framed = useAppSelector(state => state.slides.objects[id]?.frame);
  return <div className="grid grid-cols-2 gap-1.5">
    {fields.map(field => {
      if (framed && field !== "rotation" && field !== "opacity") return null;
      return <Property key={field} id={id} path={field} commit={animating ? undefined :
        value => dispatch(editScene({ type: "setPlacement", id, field, value }))} />;
    })}
  </div>;
}
