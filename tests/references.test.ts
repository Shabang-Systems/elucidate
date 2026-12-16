import { expect, test } from "bun:test";
import { displayText } from "../src/api/references";
import { emptyScene } from "../src/api/scene";

test("Org references mirror text and titles, preserve unknown IDs and stop after one level", () => {
  const scene = structuredClone(emptyScene);
  const box = { x: 0, y: 0, width: 200, height: 40 };
  scene.slides.page = { ...box, name: "Heading", children: ["field"] };
  scene.objects.field = { ...box, parent: "page", content: { kind: "text", text: "Hello" } };
  const source = "[[id:page]] — [[id:field]] / [[id:field][alias]] / [[id:missing]]";
  expect(displayText(source, scene)).toBe("Heading — Hello / alias / [[id:missing]]");
  scene.objects.field.content = { kind: "text", text: "[[id:field]]" };
  expect(displayText("[[id:field]]", scene)).toBe("[[id:field]]");
});
