# Property connections

A transition's `:connect` list adds bindings that persist until a later `:disconnect` lists their UUIDs. A numeric target receives `source × factor + offset`. Compatible strings, booleans and four-element arrays copy directly.

```lisp
(:id "38ea2ecd-f4ad-4be9-841a-a31e93baedb1"
 :source "bdc07fd9-26c9-440d-b6f6-b9f492a44dd6" :property "distance"
 :target "56096b80-6dbb-4079-b598-10a04462e7bb"
 :target-property "distance" :factor -1 :offset 660)
```

These two measurements sum to 660. Their definitions are in [constraints.lisp](../constraints.lisp/index.md). Both source and target can also be artwork IDs. Supply a unique `:id`. The target property defaults to the source property. Factor must be finite and nonzero. Its default is 1. Offset defaults to 0. Omitting factor allows the solver to reverse a later edit to the target when the source is idle. An explicit factor establishes direction.

Paths use dotted scene field names such as `style.typography.size` and `content.nodes.0.x`. Avoid `parent groups frame id children content.kind`, slashes and tildes. A target property has at most one incoming connection. Cycles fail validation.

## Property pins

The top-level `:handles` list stores controls with `:id :owner :object :property :x :y :start`. Owner is the slide or group timeline. Start is the initial owner ID or first active keyframe. X and Y position the control relative to the object. A given owner, object and property can have one pin. Geometric [handles](../constraints.lisp/Handles.md) are separate.

The property picker includes `style.radius`, `style.blur`, `style.depth` (Glass refraction), `style.typography.letterSpacing` and the frame child modes `sizing.width` and `sizing.height`. Letter spacing is in pixels. If the source has no explicit spacing, a link reads the displayed value each time the font or size changes. The source stays automatic. Sizing modes link to the same field on another child and carry the mode rather than a pixel dimension.
