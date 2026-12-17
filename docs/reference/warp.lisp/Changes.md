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
| Constraint | `:x :y :distance :angle :timing` on an existing [definition](../constraints.lisp/index.md) |
| Interpolation | `:timing :rotation-timing :unlinked :motion :appear :disappear` |

`:show` is boolean. `:opacity` is in 0–1, `:paragraphs` holds per-paragraph visibility fractions, and `:stretch` is a pair of scale factors. See [visibility effects](Effects.md). A change to a label uses `(:content (:text "New label"))`. A knot edit can use `(:content (:nodes (:0 (:x 0.25))))`. Preserve the content kind and structural references. Use `null` to clear optional fields, `()` for an empty list and `empty-map` for an empty object.

The evaluated object must satisfy the same geometry and style rules as the [base layer](../layout.lisp/Entries.md). `:unlinked t` disables interpolation for that destination. A [motion path](Motion.md) changes the route between positions.
