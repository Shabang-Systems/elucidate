import type { Scene } from "../scene";
import type { Typography } from "../style";

type Field = [Pick<Partial<Typography>, "font" | "bulletFont">, "font" | "bulletFont"];

// Keyframes only store changed fields. Never fill an inherited font when
// replacing a family, or a later style edit would stop propagating.
function* fields(type?: Partial<Typography> | null): Generator<Field> {
  if (!type) return;
  if (type.font) yield [type, "font"];
  if (type.bulletFont) yield [type, "bulletFont"];
  for (const run of Object.values(type.runs ?? {})) {
    if (run?.font) yield [run, "font"];
  }
}

export function* fontFields(objects: Scene["objects"], animation: Scene["animation"]) {
  for (const object of Object.values(objects)) {
    if (object.style?.typography) yield* fields(object.style.typography);
  }
  for (const transition of Object.values(animation?.transitions ?? {})) {
    for (const change of Object.values(transition.changes)) {
      yield* fields((change.style as { typography?: Partial<Typography> } | undefined)?.typography);
    }
  }
}

export function* deckFontFields(scene: Scene) {
  yield* fontFields(scene.objects, scene.animation);
  for (const template of scene.library?.templates ?? []) {
    yield* fontFields(Object.fromEntries(template.objects), template.animation);
  }
}
