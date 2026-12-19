# Motion path

Motion displaces an object from straight travel between the source and destination. The path stays attached as endpoints move. For a single quadratic bend, use `:motion (:x 0 :y -160)`. A piecewise cubic uses `:nodes`.

```lisp
(:motion (:nodes (
  (:at 0 :x 0 :y 0 :handle (:x 0 :y -120) :incoming (:x 0 :y 0))
  (:at 1 :x 0 :y 0 :handle (:x 0 :y 0) :incoming (:x 0 :y -120)))))
```

- `:at` increases strictly from 0 to 1 over at least two nodes.
- `:x :y` are displacements in logical units at this time fraction.
- `:handle :incoming` are required X/Y vectors relative to the node, in displacement space.
- `:independent` optionally separates the two tangents.
- `:pace` optionally supplies at least two nondecreasing distance samples beginning at 0 and ending at 1.

A [drawing knot](../types/Knot.md) instead describes geometry in fractions of an object's box. A motion waypoint never edits that geometry.

When group members share a path and their endpoints describe one rotation and uniform scale, the group turns around its moving center. The path bends the center's trajectory. A separate `:rotation-timing` controls how fast the group turns. Giving members different paths lets them travel independently.
