# constraints.lisp

This file defines geometry used by the solver. Hover candidates have no record until materialized. The root has `:version 1` and a `:constraints` association list. Each pair is a unique widget UUID and a definition.

```lisp
(:version 1 :constraints (
 ("66d88a09-e365-4a2e-a083-b97efe4bdcc1"
  (:from "96607d5f-9e69-4cc3-ab2a-75547c789c24"
   :widget "handle" :x 1320 :y 310 :locks ()))))
```

The `:from` value identifies the initial slide, group or keyframe. Include the corresponding timeline or owner transition in [warp.lisp](../warp.lisp/index.md). A definition whose start is outside known timelines cannot activate. Keep widget IDs separate from slide, object, group, keyframe and route IDs.

| Field | Value |
| --- | --- |
| `:widget` | [handle](Handles.md) or [measure](Measures.md) |
| `:x :y` | Initial slide-local position |
| `:locks` | List of [lock intervals](Locks.md), possibly empty |

To animate the geometry, use the widget UUID in a later [change](../warp.lisp/Changes.md). Elucidate retains only differences on subsequent frames. The solved positions of dependent objects are computed during evaluation.
