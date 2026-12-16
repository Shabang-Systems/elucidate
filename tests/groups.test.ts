import { expect, test } from "bun:test";
import { groupCommands, selectGroups } from "../src/api/groups";
import { editScene, emptyScene } from "../src/api/scene";

test("nested groups resolve hits at the entered level and keep their original positions", () => {
  const slides = { ...structuredClone(emptyScene), viewport: { scope: undefined as string | undefined } };
  const ids = ["a", "b", "c"];
  for (const [i, id] of ids.entries()) {
    editScene(slides, { type: "edit", payload: { type: "addObject", id, width: 100, height: 60,
      origin: { x: 125 * i, y: 80 }, content: { kind: "rectangle" } } });
  }
  editScene(slides, { type: "edit", payload: { type: "group", id: "inner", ids: ["a", "b"] } });
  editScene(slides, { type: "edit", payload: { type: "group", id: "outer", ids } });
  const outside = selectGroups({ slides });
  expect(outside.expand(["a", "c"])).toEqual(ids);
  expect(groupCommands(outside, ids)).toMatchObject({ group: false, ungroup: "outer" });
  slides.viewport.scope = "outer";
  const inside = selectGroups({ slides });
  expect(inside.expand(["b"])).toEqual(["a", "b"]);
  expect(groupCommands(inside, ["a", "b"]).ungroup).toBe("inner");
  editScene(slides, { type: "edit", payload: { type: "ungroup", id: "outer" } });
  expect(slides.objects.a.groups).toEqual(["inner"]);
  expect(slides.objectOrder).toEqual(ids);
  expect(ids.map(id => slides.objects[id].x)).toEqual([0, 125, 250]);
});
