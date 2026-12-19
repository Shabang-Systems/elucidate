# Change patches

Each `:changes` pair contains a target UUID and sparse destination fields. Supply absolute values. A change to X alone preserves Y. Elucidate recursively merges nested objects. Indexed array changes use decimal keywords such as `:0` for the first element.

```lisp
(:x 800 :rotation 90
 :style (:fill "#B9314F")
 :timing (:ease "ease-in" :duration 0.75))
```

| Target | Fields |
| --- | --- |
| Slide | `:background :gradient :opacity :timing` |
| Object | `:x :y :width :height :rotation :opacity :show :paragraphs :stretch` and nested `:content :style :sizing` as appropriate to the object |
| Frame child | `:frame-offset` gives horizontal and vertical displacement in slide units after layout |
| Constraint | `:x :y :distance :angle :timing` on an existing [definition](../constraints.lisp/index.md) |
| Interpolation | `:timing :rotation-timing :emphasis-timing :unlinked :motion :appear :disappear` |

`:show` is boolean. `:opacity` is in 0–1, `:paragraphs` holds per-paragraph visibility fractions, and `:stretch` is a pair of scale factors. See [visibility effects](Effects.md). A change to a label uses `(:content (:text "New label"))`. A knot edit can use `(:content (:nodes (:0 (:x 0.25))))`. Preserve the content kind and structural references. Use `null` to clear optional fields, `()` for an empty list and `empty-map` for an empty object.

An [image](../slides.org/Image.md) change such as `(:content (:shear -0.25))` moves the bottom edge to the left by a quarter of the box width. The first change interpolates from zero when the base image omits shear. Overshooting curves stop at the endpoint values for this property.

For example, `(:frame-offset (40 -12))` moves a child 40 units right and 12 up from its computed slot. The default is `(0 0)`. The slot stays reserved, so siblings keep their positions. Moving the parent carries the child with it.

The evaluated object must satisfy the same geometry and style rules as the [base layer](../layout.lisp/Entries.md). `:unlinked t` holds the previous pose until the entire keyframe finishes, including any longer motion on another object. Children inherit a disconnected frame’s visibility change at that same boundary. To switch at the beginning instead, use `:timing (:ease "cut")`. A [motion path](Motion.md) changes the route between positions.

A gradient with both `:kind` and `:color` replaces the whole gradient. For example, `(:gradient (:kind "linear" :color "#112233" :angle 15))` discards an earlier radial focal point. Use `(:gradient null)` to remove the gradient. Inside an object's `:style`, a partial change such as `(:gradient (:angle 45))` preserves the other gradient properties.
