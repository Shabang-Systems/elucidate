# Lock intervals

A definition's `:locks` list names the constrained components and active ranges. An empty list leaves all components free.

```lisp
(:property "x"
 :from "96607d5f-9e69-4cc3-ab2a-75547c789c24"
 :until "67440e8b-78cf-4ecf-9d40-fc6db10c0dfa")
```

- `:property` selects `x` or `y` for a handle, `distance` or `angle` for a measurement.
- `:from` includes the named starting pose.
- `:until` excludes the named ending pose. Omit it to continue to the end.

Use keys from the same timeline as the definition. Add a second interval to lock the same component again after a release. Change the authored value in [warp.lisp](../warp.lisp/Changes.md) to drive a locked target over time.

During a build, a component stays locked if both keyframes lock it. A new lock takes effect when the destination pose arrives. For example, if you lock an angle at keyframe 2, the objects can approach each other freely from keyframe 1. Moving one object in keyframe 3 then moves the other to keep the angle.
